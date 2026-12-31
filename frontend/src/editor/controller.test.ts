import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {fetchDictionary} from '../api/dictionary';
import {
  defaultSettings,
  getSettings,
  updateSettings,
} from '../storage/settings';
import {EditorController} from './controller';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() =>
    Promise.resolve('love L AH1 V\nabove AH0 B AH1 V\nmoon M UW1 N\n'),
  ),
}));

const song = 'so much love\nthe moon\n\nstars above';
const cleanups: Array<() => void> = [];

function open(content = song) {
  store({content});
  const editor = new EditorController();
  cleanups.push(editor.start());
  return editor;
}

function mount(editor: EditorController) {
  const parent = document.body.appendChild(document.createElement('div'));
  const unmount = editor.mount(parent, document.createElement('header'));
  cleanups.push(() => parent.remove());
  return {parent, unmount};
}

function store(text: {title?: string; content?: string; scratchpad?: string}) {
  const draft = {v: 1, title: '', content: '', scratchpad: '', updatedAt: 'x'};
  const value = JSON.stringify({...draft, ...text});
  localStorage.setItem('lilt:draft', value);
  return value;
}

function saved() {
  return JSON.parse(localStorage.getItem('lilt:draft') ?? '{}') as {
    title: string;
    content: string;
    scratchpad: string;
  };
}

beforeEach(() => {
  localStorage.clear();
  updateSettings(defaultSettings);
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

describe.each(['mounted', 'not mounted'])('EditorController, %s', where => {
  function start(content?: string) {
    const editor = open(content);
    if (where === 'mounted') mount(editor);
    return editor;
  }

  it('counts a line selected with its line break as one line', () => {
    const editor = start();
    editor.replaceContent('one\ntwo\nthree', {
      selection: {anchor: 4, head: 8},
      userEvent: 'input',
    });
    expect(editor.selectedLines).toEqual({first: 1, last: 1});
  });

  it('replaces the text as one undo step that keeps the cursor', () => {
    const editor = start();
    editor.setCursorLine(3);
    const moved = 'the moon\nso much love\n\nstars above';
    expect(editor.replaceContent(moved, {userEvent: 'move.line'})).toBe(true);
    expect(editor.content).toBe(moved);
    expect(editor.cursorLine).toBe(3);

    editor.replaceContent('last', {
      selection: {anchor: 2},
      userEvent: 'input',
    });
    expect(editor.undo()).toBe(true);
    expect(editor.content).toBe(moved);
    expect(editor.cursorLine).toBe(3);
    expect(editor.undo()).toBe(true);
    expect(editor.content).toBe(song);
    expect(editor.undo()).toBe(false);
    expect(editor.redo()).toBe(true);
    expect(editor.content).toBe(moved);
  });

  it('keeps values stable between changes and tells subscribers', async () => {
    const editor = start('so much love\nthe moon\nstars above');
    const listener = vi.fn();
    const unsubscribe = editor.subscribe(listener);
    await vi.waitFor(() => expect(editor.analysis[0]?.syllables).toBe(3));
    const {analysis} = editor;
    editor.setCursorLine(1);
    expect(editor.analysis).toBe(analysis);
    expect(analysis.map(line => line.rhyme?.letter)).toEqual([
      'A',
      undefined,
      'A',
    ]);

    listener.mockClear();
    editor.replaceContent('love', {userEvent: 'input'});
    expect(listener).toHaveBeenCalledTimes(1);
    expect(editor.analysis).toHaveLength(1);
    unsubscribe();
    editor.setTitle('Quiet');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not make the dictionary an undo step', async () => {
    const editor = start();
    editor.replaceContent('love', {userEvent: 'input'});
    await vi.waitFor(() => expect(editor.analysis[0]?.syllables).toBe(1));
    editor.undo();
    expect(editor.content).toBe(song);
  });

  it('loads text from another tab and forgets older undo steps', () => {
    const editor = start();
    editor.replaceContent(song.replace('stars', 'suns'), {userEvent: 'input'});
    editor.saveNow();
    editor.setCursorLine(3);

    const theirs = song.replace('much', 'little');
    const newValue = store({title: 'Theirs', content: theirs});
    window.dispatchEvent(
      new StorageEvent('storage', {key: 'lilt:draft', newValue}),
    );
    expect(editor.content).toBe(theirs);
    expect(editor.title).toBe('Theirs');
    expect(editor.cursorLine).toBe(3);
    expect(editor.undo()).toBe(false);

    editor.replaceContent('mine', {userEvent: 'input'});
    editor.undo();
    expect(editor.content).toBe(theirs);
  });

  it('turns vim on and off without losing text, cursor or undo', async () => {
    const editor = start();
    editor.replaceContent(`${song}!`, {userEvent: 'input'});
    editor.setCursorLine(1);
    updateSettings({vim: true});
    expect(editor.mode).toBe('Loading vim');
    const mode = where === 'mounted' ? 'Normal' : 'Write';
    await vi.waitFor(() => expect(editor.mode).toBe(mode));
    expect(editor.cursorLine).toBe(1);
    updateSettings({vim: false});
    expect(editor.mode).toBe('Write');
    expect(editor.content).toBe(`${song}!`);
    expect(editor.cursorLine).toBe(1);
    editor.undo();
    expect(editor.content).toBe(song);
  });

  it('starts over with nothing left to undo, and saves that', () => {
    const editor = start();
    editor.setTitle('Porch');
    editor.setScratchpad('spare');
    editor.replaceContent(`${song}!`, {userEvent: 'input'});
    editor.saveNow();
    editor.startOver();
    expect(editor.undo()).toBe(false);
    const empty = {title: '', content: '', scratchpad: ''};
    expect(editor).toMatchObject(empty);
    expect(saved()).toMatchObject(empty);
  });

  it('refuses text over the limit and says so until the next change', () => {
    const editor = start('short');
    const tooLong = {userEvent: 'input.paste'};
    expect(editor.replaceContent('é'.repeat(100_001), tooLong)).toBe(false);
    expect(editor.content).toBe('short');
    expect(editor.status).toMatch(/full/);
    expect(editor.replaceContent('a'.repeat(200_000), tooLong)).toBe(true);
    expect(editor.status).toBeUndefined();
  });
});

describe('EditorController', () => {
  it('erases a title and scratchpad that have no lyrics', () => {
    store({title: 'Porch', scratchpad: 'spare'});
    const editor = new EditorController();
    cleanups.push(editor.start());
    editor.startOver();
    expect(saved()).toMatchObject({title: '', scratchpad: ''});
  });

  it('says something for a few seconds', () => {
    vi.useFakeTimers();
    const editor = open();
    editor.notify('Copied');
    expect(editor.status).toBe('Copied');
    vi.advanceTimersByTime(4000);
    expect(editor.status).toBeUndefined();
    vi.useRealTimers();
  });

  it('normalises line ends and keeps the stored text otherwise', () => {
    const editor = open('one\r\ntwo\rthree\n');
    expect(editor.content).toBe('one\ntwo\nthree\n');
    editor.replaceContent('a\r\nb', {userEvent: 'input'});
    expect(editor.content).toBe('a\nb');
  });

  it('lets text over the limit shrink, not grow', () => {
    const long = 'a'.repeat(200_010);
    const editor = open(long);
    const event = {userEvent: 'input'};
    expect(editor.content).toHaveLength(200_010);
    expect(editor.replaceContent(`${long}a`, event)).toBe(false);
    expect(editor.replaceContent(long.slice(5), event)).toBe(true);
  });

  it('limits the title in characters and the scratchpad in bytes', () => {
    const editor = open();
    expect(editor.setTitle('🌙'.repeat(200))).toBe(true);
    expect(editor.setTitle('🌙'.repeat(201))).toBe(false);
    expect(editor.title).toBe('🌙'.repeat(200));
    expect(editor.status).toMatch(/title/);
    expect(editor.setScratchpad('a'.repeat(100_001))).toBe(false);
    expect(editor.scratchpad).toBe('');
    expect(editor.setScratchpad('spare\r\nline')).toBe(true);
    expect(editor.scratchpad).toBe('spare\nline');
  });

  it('saves all three texts at once on saveNow', () => {
    const editor = open();
    editor.setTitle('Porch');
    editor.setScratchpad('spare');
    editor.replaceContent('new', {userEvent: 'input'});
    editor.saveNow();
    expect(saved()).toMatchObject({
      title: 'Porch',
      content: 'new',
      scratchpad: 'spare',
    });
  });

  it('keeps text and undo through an unmount', () => {
    const editor = open();
    const first = mount(editor);
    editor.replaceContent('changed', {userEvent: 'input'});
    first.unmount();
    expect(first.parent.querySelector('.cm-editor')).toBeNull();
    mount(editor);
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    editor.undo();
    expect(editor.content).toBe(song);
  });

  it('reports the selected lines and clamps the cursor line', () => {
    const editor = open();
    editor.replaceContent(song, {
      selection: {anchor: 2, head: 15},
      userEvent: 'select',
    });
    expect(editor.selectedLines).toEqual({first: 0, last: 1});
    editor.setCursorLine(99);
    expect(editor.cursorLine).toBe(3);
  });

  it('restores overlays after zen and does not remember zen', () => {
    const editor = open();
    editor.toggleOverlay('stress');
    const {overlays} = getSettings();
    editor.toggleZen();
    expect(editor.mode).toBe('Zen');
    expect(getSettings().overlays).toEqual(overlays);
    editor.toggleZen();
    expect(editor.mode).toBe('Write');
    expect(getSettings().overlays).toEqual(overlays);
  });

  it('leaves zen for an overlay key, with that overlay on', () => {
    const editor = open();
    editor.toggleZen();
    editor.toggleOverlay('rhyme');
    expect(editor.zen).toBe(false);
    expect(getSettings().overlays.rhyme).toBe(true);
  });

  it('says when the dictionary fails, but not in zen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchDictionary).mockRejectedValueOnce(new Error('offline'));
    const editor = open();
    await vi.waitFor(() => expect(editor.status).toMatch(/^Rhymes/));
    editor.toggleZen();
    expect(editor.status).toBeUndefined();
  });

  it('puts a failed save first, in zen too', () => {
    const editor = open();
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    });
    editor.replaceContent('new', {userEvent: 'input'});
    editor.saveNow();
    editor.toggleZen();
    expect(editor.status).toMatch(/^Not saved/);
    vi.unstubAllGlobals();
    editor.saveNow();
    expect(editor.status).toBeUndefined();
  });
});

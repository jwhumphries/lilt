import {EditorView} from '@codemirror/view';
import {getCM, Vim} from '@replit/codemirror-vim';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {defaultSettings, updateSettings} from '../storage/settings';
import {AppContext} from '../commands/app';
import type {EditorController} from './controller';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('love L AH1 V\n')),
}));

const verse = '[Verse]\none\ntwo\nthree';
const chorus = '[Chorus]\nfour\nfive';
const song = `${verse}\n\n${chorus}`;

let editor: EditorController;
let close: () => void;

function keys(typed: string) {
  const view = EditorView.findFromDOM(document.body)!;
  const cm = getCM(view)!;
  for (const key of typed.match(/<[^>]+>|[^]/g) ?? []) {
    if (Vim.handleKey(cm, key, 'user')) continue;
    view.dispatch(view.state.replaceSelection(key), {userEvent: 'input.type'});
  }
}

beforeEach(async () => {
  localStorage.clear();
  updateSettings({...defaultSettings, vim: true});
  ({editor} = new AppContext());
  const stop = editor.start();
  const parent = document.body.appendChild(document.createElement('div'));
  const unmount = editor.mount(parent, document.createElement('header'));
  close = () => {
    unmount();
    stop();
    parent.remove();
  };
  await vi.waitUntil(() => editor.mode === 'Normal');
  editor.replaceContent(song, {selection: {anchor: 0}, userEvent: 'input'});
});

afterEach(() => close());

// happy-dom has no layout, so these jump with G where a writer would use j.
describe('vim on lyrics', () => {
  it.each([
    ['dap', 'dap', chorus],
    ['dap on the last stanza', 'Gdap', `${verse}\n`],
    ['yap and p', 'yapGo<Esc>p', `${song}\n\n${verse}\n`],
    ['dd', '2Gdd', song.replace('one\n', '')],
    ['dd and p', '2Gddp', song.replace('one\ntwo', 'two\none')],
    ['dot', '2Gdd.', song.replace('one\ntwo\n', '')],
    ['counts', '2G2dd', song.replace('one\ntwo\n', '')],
    ['a count with a motion', 'd3G', song.replace('[Verse]\none\ntwo\n', '')],
    ['visual line', '2GV3Gd', song.replace('one\ntwo\n', '')],
    [
      'visual line, then p',
      '2GV3Gdp',
      song.replace(verse, '[Verse]\nthree\none\ntwo'),
    ],
  ])('%s', (_, typed, expected) => {
    keys(typed);
    expect(editor.content).toBe(expected);
  });

  it('moves by stanza with { and }', () => {
    const lines = ['}', '}', '{', '{'].map(key => {
      keys(key);
      return editor.cursorLine;
    });
    expect(lines).toEqual([4, 7, 4, 0]);
  });

  it('undoes stanza and line edits one at a time', () => {
    keys('dap2Gdd');
    expect(editor.content).toBe('[Chorus]\nfive');
    keys('u');
    expect(editor.content).toBe(chorus);
    keys('u');
    expect(editor.content).toBe(song);
    keys('<C-r>');
    expect(editor.content).toBe(chorus);
  });

  it('names every mode in the bar', () => {
    const seen = ['i', '<Esc>', 'v', 'V', '<C-v>', '<Esc>', 'R', '<Esc>'].map(
      key => {
        keys(key);
        return editor.mode;
      },
    );
    expect(seen).toEqual([
      'Insert',
      'Normal',
      'Visual',
      'Visual line',
      'Visual block',
      'Normal',
      'Replace',
      'Normal',
    ]);
  });

  it('runs :w, :zen and :noh on this document', async () => {
    const ex = async (command: string) => {
      const cm = getCM(EditorView.findFromDOM(document.body)!)!;
      Vim.handleEx(cm as Parameters<typeof Vim.handleEx>[0], command);
      await Promise.resolve();
    };
    localStorage.clear();
    await ex('w');
    expect(localStorage.getItem('lilt:draft')).toContain('[Chorus]');
    await ex('zen');
    expect(editor.zen).toBe(true);
    await expect(ex('noh')).resolves.toBeUndefined();
  });
});

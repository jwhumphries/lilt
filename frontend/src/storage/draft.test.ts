import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {createDraftSaver, loadDraft} from './draft';
import type {Draft} from './draft';

const key = 'lilt:draft';
const corruptKey = 'lilt:draft:corrupt';
const text = {title: 'Porch light', content: 'one\ntwo', scratchpad: 'spare'};
const draft: Draft = {v: 1, ...text, updatedAt: '2026-12-30T12:00:00.000Z'};

const real = localStorage;
const savers: Array<ReturnType<typeof createDraftSaver>> = [];

function setup() {
  const onStatus = vi.fn();
  const onExternalChange = vi.fn();
  const saver = createDraftSaver({onStatus, onExternalChange});
  savers.push(saver);
  return {saver, onStatus, onExternalChange};
}

function storedDraft() {
  return JSON.parse(localStorage.getItem(key) ?? 'null') as Draft | null;
}

function saveInOtherTab(value: Draft | string) {
  const newValue = typeof value === 'string' ? value : JSON.stringify(value);
  localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent('storage', {key, newValue}));
}

// Spies on happy-dom's localStorage methods do not take effect reliably.
function stubStorage(methods: Partial<Storage>) {
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => real.getItem(name),
    setItem: (name: string, value: string) => real.setItem(name, value),
    removeItem: (name: string) => real.removeItem(name),
    ...methods,
  });
}

function full(): never {
  throw new DOMException('full', 'QuotaExceededError');
}

beforeEach(() => {
  vi.useFakeTimers();
  real.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const saver of savers.splice(0)) saver.dispose();
  vi.useRealTimers();
});

describe('loadDraft', () => {
  it('returns null when nothing is stored', () => {
    expect(loadDraft()).toBeNull();
    expect(localStorage.getItem(corruptKey)).toBeNull();
  });

  it('returns a stored draft', () => {
    localStorage.setItem(key, JSON.stringify(draft));
    expect(loadDraft()).toEqual(draft);
  });

  it.each([
    ['broken JSON', '{"v":1,"content":"my so'],
    ['null', 'null'],
    ['another version', JSON.stringify({...draft, v: 2})],
    ['a missing field', JSON.stringify({v: 1, content: 'words'})],
    ['a field of the wrong type', JSON.stringify({...draft, content: 7})],
  ])('sets aside a draft with %s', (_name, raw) => {
    localStorage.setItem(key, raw);

    expect(loadDraft()).toBeNull();
    expect(localStorage.getItem(corruptKey)).toBe(raw);

    const {saver} = setup();
    saver.update(text);
    saver.flush();
    expect(localStorage.getItem(corruptKey)).toBe(raw);
  });

  it('puts an unreadable draft back when it cannot be set aside', () => {
    localStorage.setItem(key, 'broken');
    stubStorage({
      setItem: (name, value) =>
        name === corruptKey ? full() : real.setItem(name, value),
    });

    expect(loadDraft()).toBeNull();
    expect(localStorage.getItem(key)).toBe('broken');
  });

  it('returns null when storage is blocked', () => {
    localStorage.setItem(key, JSON.stringify(draft));
    stubStorage({
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    expect(loadDraft()).toBeNull();
  });
});

describe('createDraftSaver', () => {
  it('saves 300 ms after the last change', () => {
    const {saver, onStatus} = setup();

    saver.update({...text, content: 'o'});
    vi.advanceTimersByTime(299);
    saver.update(text);
    vi.advanceTimersByTime(299);
    expect(storedDraft()).toBeNull();

    vi.advanceTimersByTime(1);
    expect(storedDraft()).toMatchObject({v: 1, ...text});
    expect(Date.parse(storedDraft()!.updatedAt)).toBe(Date.now());
    expect(onStatus.mock.calls).toEqual([['saved']]);
  });

  it('saves at once on pagehide', () => {
    const {saver} = setup();
    saver.update(text);
    window.dispatchEvent(new Event('pagehide'));
    expect(storedDraft()).toMatchObject(text);
  });

  it('saves at once when the page is hidden, not when it is shown', () => {
    const {saver} = setup();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    saver.update(text);

    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(storedDraft()).toBeNull();

    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(storedDraft()).toMatchObject(text);
  });

  it('writes nothing when nothing changed', () => {
    localStorage.setItem(key, JSON.stringify(draft));
    const {saver} = setup();
    saver.update(text);
    saver.flush();
    expect(storedDraft()).toEqual(draft);
  });

  it('reports a full disk and tries again with the next save', () => {
    const {saver, onStatus} = setup();
    stubStorage({setItem: full});
    saver.update(text);
    vi.advanceTimersByTime(300);
    expect(onStatus).toHaveBeenLastCalledWith('failed');

    vi.unstubAllGlobals();
    window.dispatchEvent(new Event('pagehide'));
    expect(onStatus).toHaveBeenLastCalledWith('saved');
    expect(storedDraft()).toMatchObject(text);
  });

  it('takes the text another tab saved', () => {
    const {onExternalChange} = setup();
    saveInOtherTab(draft);
    expect(onExternalChange.mock.calls).toEqual([[draft]]);
  });

  it('does not save text from another tab again', () => {
    const {saver} = setup();
    saveInOtherTab(draft);
    const setItem = vi.fn();
    stubStorage({setItem});
    saver.update(text);
    vi.advanceTimersByTime(300);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('keeps an unsaved change when another tab saves, and wins', () => {
    const {saver, onExternalChange} = setup();
    saver.update({...text, content: 'mine'});
    saveInOtherTab(draft);
    expect(onExternalChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);
    expect(storedDraft()?.content).toBe('mine');
  });

  it('keeps a change that failed to save when another tab saves', () => {
    const {saver, onExternalChange} = setup();
    stubStorage({setItem: full});
    saver.update({...text, content: 'mine'});
    vi.advanceTimersByTime(300);
    vi.unstubAllGlobals();

    saveInOtherTab(draft);
    expect(onExternalChange).not.toHaveBeenCalled();
  });

  it('ignores unreadable data, other keys and cleared storage', () => {
    const {onExternalChange} = setup();
    saveInOtherTab('broken');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'other',
        newValue: JSON.stringify(draft),
      }),
    );
    window.dispatchEvent(new StorageEvent('storage', {key: null}));
    expect(onExternalChange).not.toHaveBeenCalled();
  });

  it('catches up when restored from the back/forward cache', () => {
    const {onExternalChange} = setup();
    localStorage.setItem(key, JSON.stringify(draft));
    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', {value: true});
    window.dispatchEvent(event);
    expect(onExternalChange.mock.calls).toEqual([[draft]]);
  });

  it('saves on dispose, then stops listening', () => {
    const {saver, onExternalChange} = setup();
    saver.update(text);
    saver.dispose();
    expect(storedDraft()).toMatchObject(text);

    saveInOtherTab({...draft, content: 'later'});
    expect(onExternalChange).not.toHaveBeenCalled();
  });
});

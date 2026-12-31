import {afterEach, describe, expect, it, vi} from 'vitest';
import {handleAppKey, keyHint} from './keys';

function press(init: KeyboardEventInit, key: string, altGraph = false) {
  const run = vi.fn();
  const event = new KeyboardEvent('keydown', {cancelable: true, ...init});
  vi.spyOn(event, 'getModifierState').mockImplementation(
    name => altGraph && name === 'AltGraph',
  );
  const handled = handleAppKey(event, [{key, run}]);
  expect(run).toHaveBeenCalledTimes(handled ? 1 : 0);
  expect(event.defaultPrevented).toBe(handled);
  return handled;
}

function onPlatform(userAgent: string) {
  vi.stubGlobal('navigator', {userAgent});
}

const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
const linux = 'Mozilla/5.0 (X11; Linux x86_64)';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('handleAppKey', () => {
  it('matches Alt keys by position, whatever character Option types', () => {
    onPlatform(mac);
    expect(press({key: '¡', code: 'Digit1', altKey: true}, 'Alt-1')).toBe(true);
    expect(press({key: 'ß', code: 'KeyS', altKey: true}, 'Alt-s')).toBe(true);
    expect(press({key: '1', code: 'Digit1'}, 'Alt-1')).toBe(false);
  });

  it('leaves AltGraph characters alone', () => {
    onPlatform(linux);
    const init = {key: '¹', code: 'Digit1', altKey: true};
    expect(press(init, 'Alt-1', true)).toBe(false);
    expect(press(init, 'Alt-1')).toBe(true);
    expect(press({...init, ctrlKey: true}, 'Alt-1')).toBe(false);
  });

  it('accepts Option in Firefox, which reports it as AltGraph', () => {
    onPlatform(mac);
    const init = {key: '¡', code: 'Digit1', altKey: true};
    expect(press(init, 'Alt-1', true)).toBe(true);
  });

  it('reads Mod as Cmd on a Mac and Ctrl elsewhere', () => {
    const cmd = {key: 'k', code: 'KeyK', metaKey: true};
    const ctrl = {key: 'k', code: 'KeyK', ctrlKey: true};
    onPlatform(mac);
    expect(press(cmd, 'Mod-k')).toBe(true);
    expect(press(ctrl, 'Mod-k')).toBe(false);
    onPlatform(linux);
    expect(press(ctrl, 'Mod-k')).toBe(true);
    expect(press({...ctrl, shiftKey: true}, 'Mod-k')).toBe(false);
    expect(press({key: '/', code: 'Slash', ctrlKey: true}, 'Mod-/')).toBe(true);
    const redo = {key: 'Z', code: 'KeyZ', ctrlKey: true, shiftKey: true};
    expect(press(redo, 'Mod-Shift-z')).toBe(true);
  });

  it('stays out of input methods', () => {
    const init = {key: '1', code: 'Digit1', altKey: true, isComposing: true};
    expect(press(init, 'Alt-1')).toBe(false);
  });
});

describe('keyHint', () => {
  it('names keys the way each platform does', () => {
    onPlatform(mac);
    expect(['Alt-1', 'Mod-k', 'Mod-/'].map(keyHint)).toEqual([
      '⌥1',
      '⌘K',
      '⌘/',
    ]);
    onPlatform(linux);
    expect(['Alt-1', 'Mod-k', 'Mod-/'].map(keyHint)).toEqual([
      'Alt+1',
      'Ctrl+K',
      'Ctrl+/',
    ]);
  });
});

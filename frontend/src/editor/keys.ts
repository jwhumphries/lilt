import {Prec} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {EditorView} from '@codemirror/view';

export interface AppKey {
  /** CodeMirror's notation: 'Alt-1', 'Alt-s', 'Mod-k', 'Mod-Shift-z'. */
  key: string;
  run: () => void;
}

/** Keys that work while an editor has focus, ahead of vim and its keymaps. */
export function appKeys(keys: AppKey[]): Extension {
  return Prec.highest(
    EditorView.domEventHandlers({keydown: event => handleAppKey(event, keys)}),
  );
}

/** Runs the matching key, if any, and stops the browser's own action. */
export function handleAppKey(event: KeyboardEvent, keys: AppKey[]): boolean {
  if (event.isComposing) return false;
  const match = keys.find(({key}) => matches(event, key));
  if (!match) return false;
  event.preventDefault();
  match.run();
  return true;
}

function matches(event: KeyboardEvent, key: string): boolean {
  const [name = '', ...modifiers] = key.split('-').reverse();
  const mac = isMac();
  const mod = modifiers.includes('Mod');
  const alt = modifiers.includes('Alt');
  if (
    event.altKey !== alt ||
    event.shiftKey !== modifiers.includes('Shift') ||
    event.metaKey !== (mod && mac) ||
    event.ctrlKey !== (mod && !mac)
  ) {
    return false;
  }
  if (!alt) return event.key.toLowerCase() === name;
  // Firefox reports AltGraph for the Option key.
  if (!mac && event.getModifierState('AltGraph')) return false;
  return (
    event.code === (/\d/.test(name) ? 'Digit' : 'Key') + name.toUpperCase()
  );
}

/** 'Alt-1' as '⌥1' on a Mac and 'Alt+1' elsewhere. */
export function keyHint(key: string): string {
  const parts = key.split('-').map(part => part.replace(/^[a-z]$/, upper));
  if (!isMac()) return parts.join('+').replace('Mod', 'Ctrl');
  return parts
    .join('')
    .replace('Mod', '⌘')
    .replace('Alt', '⌥')
    .replace('Shift', '⇧');
}

function upper(letter: string) {
  return letter.toUpperCase();
}

function isMac() {
  return /Mac|iPhone|iPad/.test(navigator.userAgent);
}

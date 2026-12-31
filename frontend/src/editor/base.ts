import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
} from '@codemirror/commands';
import {Compartment, EditorState} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {drawSelection, EditorView, keymap, placeholder} from '@codemirror/view';
import type {EditorController} from './controller';
import {appKeys} from './keys';
import {fits} from './limits';
import {baseTheme} from './theme';
import {exTarget, vimKeys} from './vim';

const vimCompartment = new Compartment();
const historyCompartment = new Compartment();

interface BaseOptions {
  editor: EditorController;
  label: string;
  placeholder?: string;
  maxBytes: number;
  /** Called when text is refused because it would pass `maxBytes`. */
  onRefused: () => void;
  vim: boolean;
  onVimMode: (name: string | null) => void;
}

/** What the lyrics and the scratchpad share. Order matters: see SPEC 8.1. */
export function baseExtensions(options: BaseOptions): Extension {
  return [
    vimCompartment.of(options.vim ? vimKeys(options.onVimMode) : []),
    exTarget.of(options.editor),
    appKeys(options.editor.keys),
    historyCompartment.of(history()),
    drawSelection(),
    EditorView.lineWrapping,
    placeholder(options.placeholder ?? ''),
    keymap.of([
      ...defaultKeymap,
      ...historyKeymap,
      // CodeMirror leaves this out on Windows.
      {key: 'Mod-Shift-z', run: redo, preventDefault: true},
    ]),
    EditorView.contentAttributes.of({
      'aria-label': options.label,
      spellcheck: 'true',
      autocorrect: 'off',
      autocapitalize: 'off',
    }),
    EditorState.changeFilter.of(tr => {
      if (
        !tr.docChanged ||
        fits(tr.newDoc, options.maxBytes, tr.startState.doc)
      )
        return true;
      options.onRefused();
      return false;
    }),
    baseTheme,
  ];
}

export function hasVim(state: EditorState): boolean {
  const current = vimCompartment.get(state);
  return Array.isArray(current) && current.length > 0;
}

/** Turns vim on or off in place: text, cursor and undo stay. */
export function setVim(on: boolean, onMode: BaseOptions['onVimMode']) {
  return vimCompartment.reconfigure(on ? vimKeys(onMode) : []);
}

/** Dispatch both, in order, to forget every undo step. */
export function clearHistory() {
  return [
    {effects: historyCompartment.reconfigure([])},
    {effects: historyCompartment.reconfigure(history())},
  ];
}

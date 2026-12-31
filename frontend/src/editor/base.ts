import {
  defaultKeymap,
  history,
  historyKeymap,
  redo,
} from '@codemirror/commands';
import {Compartment, EditorState} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {drawSelection, EditorView, keymap, placeholder} from '@codemirror/view';
import {fits} from './limits';
import {baseTheme} from './theme';

const vimCompartment = new Compartment();
const historyCompartment = new Compartment();

interface BaseOptions {
  label: string;
  placeholder?: string;
  maxBytes: number;
  /** Called when text is refused because it would pass `maxBytes`. */
  onRefused: () => void;
  /** Vim's extension, `waitForVim`, or none. */
  vim: Extension;
}

/** What the lyrics and the scratchpad share. Order matters: see SPEC 8.1. */
export function baseExtensions(options: BaseOptions): Extension {
  return [
    vimCompartment.of(options.vim),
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

/** Until vim has loaded, its keys must not be typed into the text. */
export const waitForVim = EditorState.readOnly.of(true);

/** Changes vim in place: text, cursor and undo stay. */
export function setVim(vim: Extension) {
  return vimCompartment.reconfigure(vim);
}

/** Dispatch both, in order, to forget every undo step. */
export function clearHistory() {
  return [
    {effects: historyCompartment.reconfigure([])},
    {effects: historyCompartment.reconfigure(history())},
  ];
}

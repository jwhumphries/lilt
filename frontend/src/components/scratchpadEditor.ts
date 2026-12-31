import {isolateHistory} from '@codemirror/commands';
import {EditorState, Transaction} from '@codemirror/state';
import type {StateEffect, TransactionSpec} from '@codemirror/state';
import {EditorView} from '@codemirror/view';
import {baseExtensions, hasVim, setVim} from '../editor/base';
import {smallestChange} from '../editor/change';
import type {EditorController} from '../editor/controller';
import {appKeys} from '../editor/keys';
import type {AppKey} from '../editor/keys';
import {fits, maxScratchpadBytes} from '../editor/limits';
import {getSettings, subscribeSettings} from '../storage/settings';

type OnMode = (name: string | null) => void;

const theme = EditorView.theme({
  '&': {color: 'var(--muted)', '--rows': '1.45'},
  '.cm-scroller': {padding: '0 22px', fontSize: '16px'},
  // Tells a new line from a wrapped one.
  '.cm-line': {paddingBottom: '12px'},
});

/**
 * The editor in the scratchpad panel. It outlives the panel, so closing that
 * keeps the cursor, scroll and undo. `controller.scratchpad` stays the saved
 * value.
 */
export class ScratchpadEditor {
  private readonly editor: EditorController;
  private view: EditorView | null = null;
  private unmountedState: EditorState;
  /** Where the panel is scrolled to when it opens. */
  private scrollTo: StateEffect<unknown> | undefined;
  private text: string;
  private vimMode: string | null = null;
  private focused = false;
  private onMode: OnMode | null = null;

  constructor(editor: EditorController, keys: AppKey[]) {
    this.editor = editor;
    this.text = editor.scratchpad;
    this.unmountedState = EditorState.create({
      doc: this.text,
      extensions: [
        theme,
        // Ahead of the app's keys, so these win.
        appKeys(keys),
        // The controller refuses the same text, and tells the writer.
        EditorState.changeFilter.of(
          tr =>
            !tr.docChanged ||
            fits(tr.newDoc, maxScratchpadBytes, tr.startState.doc) ||
            editor.setScratchpad(tr.newDoc.toString()),
        ),
        baseExtensions({
          editor,
          label: 'Scratchpad',
          maxBytes: Infinity,
          onRefused: () => {},
          vim: getSettings().vim,
          onVimMode: this.setVimMode,
        }),
      ],
    });
    editor.subscribe(this.followController);
  }

  /** `onMode` gets vim's mode while the focus is here, and null otherwise. */
  mount(parent: HTMLElement, onMode: OnMode): () => void {
    this.onMode = onMode;
    const view = new EditorView({
      parent,
      state: this.unmountedState,
      scrollTo: this.scrollTo,
      dispatchTransactions: (trs, target) => {
        target.update(trs);
        this.afterUpdate(trs);
      },
    });
    this.view = view;
    this.applyVim();
    const unsubscribe = subscribeSettings(this.applyVim);
    const onFocus = () => this.setFocused(true);
    const onBlur = ({relatedTarget}: FocusEvent) =>
      this.setFocused(
        relatedTarget instanceof Node && parent.contains(relatedTarget),
      );
    parent.addEventListener('focusin', onFocus);
    parent.addEventListener('focusout', onBlur);

    return () => {
      parent.removeEventListener('focusin', onFocus);
      parent.removeEventListener('focusout', onBlur);
      unsubscribe();
      this.setFocused(false);
      this.onMode = null;
      this.unmountedState = view.state;
      this.scrollTo = view.scrollSnapshot();
      this.view = null;
      view.destroy();
    };
  }

  /** Works once the panel is on the page. */
  focus() {
    this.view?.focus();
  }

  get hasFocus(): boolean {
    return this.focused;
  }

  /** Zero-based. */
  get selectedLines(): {first: number; last: number} {
    const {doc, selection} = this.state;
    const {from, to, empty} = selection.main;
    const first = doc.lineAt(from).number - 1;
    const end = doc.lineAt(to);
    // Selecting a whole line also selects its line break.
    const last = !empty && to === end.from ? end.number - 2 : end.number - 1;
    return {first, last};
  }

  /** One undo step. False when the lines do not fit and were refused. */
  append(lines: string[]): boolean {
    const {doc} = this.state;
    const gap = doc.line(doc.lines).length > 0 ? '\n' : '';
    const insert = gap + lines.join('\n');
    this.scrollTo = EditorView.scrollIntoView(doc.length + insert.length);
    this.edit({
      changes: {from: doc.length, insert},
      userEvent: 'input',
      effects: this.scrollTo,
    });
    return this.state.doc !== doc;
  }

  /** One undo step. The cursor goes to the line that takes their place. */
  removeLines(first: number, last: number) {
    const {doc} = this.state;
    const {from} = doc.line(first + 1);
    const {to} = doc.line(last + 1);
    const atEnd = to === doc.length;
    this.edit({
      changes: atEnd ? {from: Math.max(from - 1, 0), to} : {from, to: to + 1},
      selection: {anchor: atEnd && first > 0 ? doc.line(first).from : from},
      userEvent: 'delete.line',
      scrollIntoView: true,
    });
  }

  private get state(): EditorState {
    return this.view?.state ?? this.unmountedState;
  }

  private edit(spec: TransactionSpec) {
    this.dispatch({...spec, annotations: isolateHistory.of('full')});
  }

  private dispatch(spec: TransactionSpec) {
    if (this.view) {
      this.view.dispatch(spec);
      return;
    }
    const tr = this.unmountedState.update(spec);
    this.unmountedState = tr.state;
    this.afterUpdate([tr]);
  }

  private afterUpdate(trs: readonly Transaction[]) {
    if (!trs.some(tr => tr.docChanged)) return;
    this.text = this.state.doc.toString();
    this.editor.setScratchpad(this.text);
    this.followController();
  }

  /** Text from elsewhere, such as another tab. Undo here does not revert it. */
  private followController = () => {
    const {scratchpad} = this.editor;
    if (scratchpad === this.text) return;
    this.dispatch({
      changes: smallestChange(this.text, scratchpad),
      annotations: Transaction.addToHistory.of(false),
      filter: false,
    });
  };

  private applyVim = () => {
    const {vim} = getSettings();
    if (vim !== hasVim(this.state)) {
      this.dispatch({effects: setVim(vim, this.setVimMode)});
    }
  };

  private setVimMode = (name: string | null) => {
    this.vimMode = name;
    this.reportMode();
  };

  private setFocused(focused: boolean) {
    this.focused = focused;
    this.reportMode();
  }

  private reportMode() {
    this.onMode?.(this.focused ? this.vimMode : null);
  }
}

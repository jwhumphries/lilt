import {isolateHistory, redo, undo} from '@codemirror/commands';
import {EditorSelection, EditorState, Transaction} from '@codemirror/state';
import type {Extension, TransactionSpec} from '@codemirror/state';
import {EditorView} from '@codemirror/view';
import {analyze} from '../analysis';
import type {Lexicon, LineAnalysis} from '../analysis';
import type {Command} from '../commands/registry';
import {createDictionary} from '../dictionary/client';
import {createDraftStore} from '../storage/draft';
import {
  getSettings,
  subscribeSettings,
  updateSettings,
} from '../storage/settings';
import type {OverlayId} from '../storage/settings';
import type {SaveState, TextStore} from '../storage/store';
import {sameText} from '../storage/text';
import type {DocumentText} from '../storage/text';
import {
  analysisField,
  lexiconField,
  lexiconReady,
  noOverlays,
  overlaysField,
  setOverlays,
} from './analysis';
import {baseExtensions, clearHistory, setVim, waitForVim} from './base';
import {smallestChange} from './change';
import {lineGutters} from './gutters';
import {holdLine} from './holdLine';
import {
  fits,
  maxContentBytes,
  maxScratchpadBytes,
  maxTitleLength,
  titleFits,
} from './limits';
import {markRoom, wordMarks} from './marks';
import {pageMouse} from './pageMouse';
import {showTitle} from './showTitle';
import {lyricsTheme} from './theme';
import {upToTitle} from './titleKeys';
import type {vimKeys} from './vim';

export interface ReplaceOptions {
  /** Offsets in the new text. Without it the cursor moves with the text. */
  selection?: {anchor: number; head?: number};
  /** CodeMirror's name for the action, such as 'move.line'. */
  userEvent: string;
}

/** Where the writer is typing. */
export interface Place {
  inTitle: boolean;
  anchor: number;
  head: number;
}

type VimStatus = 'off' | 'loading' | 'failed' | 'on';
type OnVimMode = (name: string | null) => void;
type Dictionary = ReturnType<typeof createDictionary>;

const notSaved = 'Not saved in this browser. Copy your text to keep it.';
const noVim = 'Vim keys unavailable. Reload to try again.';
const noRhymes = 'Rhymes unavailable. Reload to try again.';
const refused = {
  title: `That title is over ${maxTitleLength} characters. The last change was not added.`,
  content: 'This document is full. The last change was not added.',
  scratchpad: 'The scratchpad is full. The last change was not added.',
};

/**
 * One open document. It owns the lyrics editor's state, which is the only
 * copy of the text, and works the same with the editor hidden or not mounted.
 * Its getters keep returning the same value until it changes, so they work as
 * `useSyncExternalStore` snapshots: see `useEditorValue`.
 */
export class EditorController {
  private view: EditorView | null = null;
  private unmountedState: EditorState;
  private titleInput: HTMLInputElement | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly store: TextStore;
  private dictionary: Dictionary | null = null;

  private titleText: string;
  private scratchpadText: string;
  private contentCache: {doc: EditorState['doc']; text: string} | null = null;
  private readonly runCommand: (command: Command) => void;
  private loadCount = 0;
  private vim: VimStatus;
  private makeVim: typeof vimKeys | null = null;
  private vimMode: string | null = null;
  private zenOn = false;
  private dictionaryFailed = false;
  private notice: string | null = null;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;

  /** `runCommand` is for vim's `:` commands. */
  constructor(
    runCommand: (command: Command) => void = () => {},
    store: TextStore = createDraftStore(),
  ) {
    this.runCommand = runCommand;
    this.store = store;
    this.titleText = oneLine(store.text.title);
    this.scratchpadText = normalizeNewlines(store.text.scratchpad);

    const lexicon: Lexicon = {
      get: word => this.dictionary?.lexicon.get(word),
    };
    const settings = getSettings();
    this.vim = settings.vim ? 'loading' : 'off';
    this.unmountedState = EditorState.create({
      doc: normalizeNewlines(store.text.content),
      extensions: [
        // Before the base theme, as the first of two themes wins.
        lyricsTheme,
        baseExtensions({
          label: 'Lyrics',
          placeholder: 'Start writing',
          maxBytes: maxContentBytes,
          onRefused: () => this.refuse('content'),
          vim: this.vimFor(this.setVimMode),
        }),
        upToTitle(() => this.focusTitle()),
        lexiconField.init(() => lexicon),
        overlaysField.init(() => settings.overlays),
        analysisField,
        wordMarks,
        markRoom,
        lineGutters,
        pageMouse,
        showTitle,
      ],
    });
  }

  /** Loads the dictionary, saves the text, follows settings. Returns a stop. */
  start(): () => void {
    this.dictionaryFailed = false;
    const dictionary = createDictionary({
      onReady: () => this.dispatch({effects: lexiconReady.of(null)}),
      onError: () => {
        this.dictionaryFailed = true;
        this.emit();
      },
    });
    this.dictionary = dictionary;
    if (!sameText(this.store.text, this.text)) this.load(this.store.text);
    const stopSaving = this.store.start({
      onText: text => this.load(text),
      onState: () => this.emit(),
    });
    const unsubscribe = subscribeSettings(this.applySettings);
    this.applySettings();

    return () => {
      unsubscribe();
      dictionary.dispose();
      stopSaving();
      this.dictionary = null;
    };
  }

  /** Shows the editor. `header` scrolls with the text, above it. */
  mount(parent: HTMLElement, header: HTMLElement): () => void {
    const view = new EditorView({
      parent,
      state: this.unmountedState,
      dispatchTransactions: (trs, target) => {
        target.update(trs);
        this.afterUpdate(trs);
      },
    });
    header.classList.add('cm-page-header');
    view.scrollDOM.prepend(header);
    this.view = view;
    return () => {
      this.unmountedState = view.state;
      this.view = null;
      view.destroy();
    };
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get content(): string {
    const {doc} = this.state;
    if (this.contentCache?.doc !== doc) {
      this.contentCache = {doc, text: doc.toString()};
    }
    return this.contentCache.text;
  }

  get title(): string {
    return this.titleText;
  }

  get scratchpad(): string {
    return this.scratchpadText;
  }

  get saveState(): SaveState {
    return this.store.state;
  }

  /** Goes up when text from elsewhere replaces all three texts. */
  get loads(): number {
    return this.loadCount;
  }

  /** One entry per line of `content`. */
  get analysis(): LineAnalysis[] {
    return this.state.field(analysisField);
  }

  /** What `analysis` would be for other text, such as a move not made yet. */
  analyze(content: string): LineAnalysis[] {
    return analyze(content, this.state.field(lexiconField));
  }

  /** Zero-based, like `Stanza.from` and the index in `analysis`. */
  get cursorLine(): number {
    const {doc, selection} = this.state;
    return doc.lineAt(selection.main.head).number - 1;
  }

  /** Zero-based. A new object each time, so not a store snapshot. */
  get selectedLines(): {first: number; last: number} {
    const {doc, selection} = this.state;
    const {from, to, empty} = selection.main;
    const end = doc.lineAt(to);
    // Selecting a whole line also selects its line break.
    const breakOnly = !empty && to === end.from;
    return {
      first: doc.lineAt(from).number - 1,
      last: end.number - (breakOnly ? 2 : 1),
    };
  }

  get zen(): boolean {
    return this.zenOn;
  }

  /** The bar's name for the current mode. */
  get mode(): string {
    if (this.vimMode !== null) return this.vimMode;
    if (this.zenOn) return 'Zen';
    return this.vim === 'loading' ? 'Loading vim' : 'Write';
  }

  /** When this changes, other editors have to `setVim(vimFor(onMode))`. */
  get vimStatus(): VimStatus {
    return this.vim;
  }

  /** What an editor needs now for the vim setting. `onMode` is its own. */
  vimFor(onMode: OnVimMode): Extension {
    if (this.vim === 'loading') return waitForVim;
    if (this.vim !== 'on' || !this.makeVim) return [];
    return this.makeVim({onMode, runCommand: this.runCommand});
  }

  /** What the bar has to tell the writer, most serious first. */
  get status(): string | undefined {
    const {atRisk, message} = this.store.state;
    if (atRisk) return notSaved;
    if (this.notice !== null) return this.notice;
    if (message !== null) return message;
    if (this.zenOn) return undefined;
    if (this.vim === 'failed') return noVim;
    return this.dictionaryFailed ? noRhymes : undefined;
  }

  /** False when the title is too long and was refused. */
  setTitle(next: string): boolean {
    const title = oneLine(next);
    if (!titleFits(title, this.titleText)) return this.refuse('title');
    if (title !== this.titleText) {
      this.titleText = title;
      this.textChanged();
    }
    return true;
  }

  /** False when the text is too long and was refused. */
  setScratchpad(next: string): boolean {
    const text = normalizeNewlines(next);
    if (!fits(text, maxScratchpadBytes, this.scratchpadText)) {
      return this.refuse('scratchpad');
    }
    if (text !== this.scratchpadText) {
      this.scratchpadText = text;
      this.textChanged();
    }
    return true;
  }

  /**
   * Makes the lyrics read `next`, as one undo step that touches only the part
   * that differs. False when `next` is too long and was refused.
   */
  replaceContent(
    next: string,
    {selection, userEvent}: ReplaceOptions,
  ): boolean {
    const text = normalizeNewlines(next);
    if (!fits(text, maxContentBytes, this.content)) {
      return this.refuse('content');
    }
    this.dispatch({
      changes: smallestChange(this.content, text),
      selection: selection && clampSelection(selection, text.length),
      userEvent,
      annotations: isolateHistory.of('full'),
      scrollIntoView: true,
    });
    return true;
  }

  undo(): boolean {
    return undo(this.commandTarget);
  }

  redo(): boolean {
    return redo(this.commandTarget);
  }

  /** Moves to the start of a line. The cursor's own line changes nothing. */
  setCursorLine(line: number) {
    if (line === this.cursorLine) return;
    const {doc} = this.state;
    const number = Math.min(Math.max(line + 1, 1), doc.lines);
    this.dispatch({
      selection: {anchor: doc.line(number).from},
      userEvent: 'select',
      scrollIntoView: true,
    });
  }

  focus() {
    this.view?.focus();
  }

  get place(): Place {
    const {anchor, head} = this.state.selection.main;
    const {titleInput} = this;
    const inTitle =
      titleInput !== null && titleInput === document.activeElement;
    return inTitle
      ? {
          inTitle,
          anchor: titleInput.selectionStart ?? 0,
          head: titleInput.selectionEnd ?? 0,
        }
      : {inTitle, anchor, head};
  }

  goTo(place: Place) {
    if (place.inTitle) {
      this.titleInput?.focus();
      this.titleInput?.setSelectionRange(place.anchor, place.head);
      return;
    }
    this.dispatch({
      selection: clampSelection(place, this.state.doc.length),
      scrollIntoView: true,
    });
    this.focus();
  }

  /** From the title: focus the text, on its first line. */
  enterText() {
    this.dispatch({selection: {anchor: 0}, scrollIntoView: true});
    this.focus();
  }

  attachTitle(input: HTMLInputElement | null) {
    this.titleInput = input;
  }

  /** In zen, leaves it and makes sure this overlay is showing. */
  toggleOverlay(id: OverlayId) {
    const {overlays} = getSettings();
    const show = this.zenOn || !overlays[id];
    this.zenOn = false;
    updateSettings({overlays: {...overlays, [id]: show}});
    this.applySettings();
    this.emit();
  }

  toggleZen = () => {
    this.zenOn = !this.zenOn;
    this.applySettings();
    this.emit();
  };

  saveNow() {
    this.store.saveNow();
  }

  /** Erases all three texts and the undo history. */
  startOver() {
    this.load({title: '', content: '', scratchpad: ''});
    this.textChanged();
    this.saveNow();
  }

  /** Says something in the bar for a few seconds. */
  notify(message: string) {
    this.setNotice(message);
    this.emit();
    this.noticeTimer = setTimeout(() => {
      this.setNotice(null);
      this.emit();
    }, 4000);
  }

  private get text(): DocumentText {
    return {
      title: this.titleText,
      content: this.content,
      scratchpad: this.scratchpadText,
    };
  }

  private get state(): EditorState {
    return this.view?.state ?? this.unmountedState;
  }

  private get commandTarget() {
    return (
      this.view ?? {
        state: this.unmountedState,
        dispatch: (tr: Transaction) => this.applyUnmounted(tr),
      }
    );
  }

  private dispatch(spec: TransactionSpec) {
    if (this.view) this.view.dispatch(spec);
    else this.applyUnmounted(this.unmountedState.update(spec));
  }

  private applyUnmounted(tr: Transaction) {
    this.unmountedState = tr.state;
    this.afterUpdate([tr]);
  }

  private afterUpdate(trs: readonly Transaction[]) {
    if (trs.some(tr => tr.docChanged)) this.textChanged();
    else this.emit();
  }

  private textChanged() {
    this.setNotice(null);
    this.store.update(this.text);
    this.emit();
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }

  private refuse(part: keyof typeof refused): false {
    this.setNotice(refused[part]);
    this.emit();
    return false;
  }

  private setNotice(notice: string | null) {
    clearTimeout(this.noticeTimer);
    this.notice = notice;
  }

  /**
   * Text from another tab is a new starting point: undo stops there, because
   * older steps would bring back text the other tab has already replaced.
   */
  private load(draft: DocumentText) {
    this.loadCount += 1;
    this.titleText = oneLine(draft.title);
    this.scratchpadText = normalizeNewlines(draft.scratchpad);
    const text = normalizeNewlines(draft.content);
    const changes = smallestChange(this.content, text);
    const {head} = this.state.selection.main;
    const {number, from} = this.state.doc.lineAt(head);
    this.dispatch({
      changes,
      annotations: Transaction.addToHistory.of(false),
      filter: false,
    });
    if (changes.from < head && head < changes.to) {
      // The cursor's own spot was replaced: keep its line and column.
      const {doc} = this.state;
      const line = doc.line(Math.min(number, doc.lines));
      this.dispatch({
        selection: {anchor: Math.min(line.from + head - from, line.to)},
      });
    }
    for (const spec of clearHistory()) this.dispatch(spec);
  }

  private setVimMode: OnVimMode = name => {
    if (name === this.vimMode) return;
    this.vimMode = name;
    this.emit();
  };

  private applySettings = () => {
    const {vim, overlays} = getSettings();
    if (!vim) this.changeVim('off');
    else if (this.vim === 'off') this.changeVim('loading');
    if (this.vim === 'loading') void this.loadVim();
    const next = this.zenOn ? noOverlays : overlays;
    if (next === this.state.field(overlaysField)) return;
    const show = () => this.dispatch({effects: setOverlays.of(next)});
    if (this.view) holdLine(this.view, show);
    else show();
  };

  private async loadVim() {
    let next: VimStatus = 'failed';
    try {
      ({vimKeys: this.makeVim} = await import('./vim'));
      next = 'on';
    } catch {
      // The bar says so.
    }
    // It may have been turned off in the meantime.
    if (this.vim === 'loading') this.changeVim(next);
  }

  private changeVim(vim: VimStatus) {
    if (vim === this.vim) return;
    this.vim = vim;
    this.dispatch({effects: setVim(this.vimFor(this.setVimMode))});
  }

  private focusTitle(): boolean {
    this.titleInput?.focus();
    return this.titleInput !== null;
  }
}

function normalizeNewlines(text: string) {
  return text.replace(/\r\n?/g, '\n');
}

function oneLine(text: string) {
  return text.replace(/[\r\n]+/g, ' ');
}

function clampSelection(
  {anchor, head = anchor}: NonNullable<ReplaceOptions['selection']>,
  length: number,
) {
  return EditorSelection.single(
    Math.min(anchor, length),
    Math.min(head, length),
  );
}

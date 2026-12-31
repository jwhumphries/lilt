import type {Document, User} from '../api/types';
import {EditorController} from '../editor/controller';
import type {Reorder, ReorderHandle} from '../reorder/Reorder';
import type {DocumentStore} from '../storage/documentStore';
import {createDraftStore} from '../storage/draft';
import type {DraftStore} from '../storage/draft';

export type DialogName = 'palette' | 'shortcuts' | 'startOver' | 'signOut';
export type Screen = 'write' | 'reorder';

export interface AppView {
  dialog: DialogName | null;
  scratchpad: boolean;
  /** The screen that has the keys. */
  screen: Screen;
  /** The screen on top. During a switch this is still the old one. */
  shown: Screen;
}

/** Leaving the page. It saves the open text on its way out. */
export interface AppNavigation {
  signedIn: boolean;
  /** Null when nobody is signed in, undefined while that is not known. */
  user: User | null | undefined;
  /** Whether new accounts are allowed. */
  signups: boolean;
  signOut: () => Promise<unknown>;
  open: (path: string) => void;
  createDocument: (clientKey: string) => Promise<Document>;
}

/** What commands act on. `useAppView` renders again when `view` changes. */
export class AppContext {
  readonly store: DraftStore | DocumentStore;
  readonly editor: EditorController;
  private navigation: AppNavigation | null = null;
  /** The Reorder screen, while it is on the page. */
  reorder: ReorderHandle | null = null;
  /** The Reorder component, once it has loaded. */
  Reorder: typeof Reorder | null = null;
  private current: AppView = {
    dialog: null,
    scratchpad: false,
    screen: 'write',
    shown: 'write',
  };
  private readonly listeners = new Set<() => void>();

  constructor(store: DraftStore | DocumentStore = createDraftStore()) {
    this.store = store;
    this.editor = new EditorController(command => command.run(this), store);
  }

  /** Null until the page is ready. */
  get nav(): AppNavigation | null {
    return this.navigation;
  }

  attachNavigation(navigation: AppNavigation) {
    const before = this.navigation;
    this.navigation = navigation;
    // The page offers signing in or the documents, whichever applies.
    const changed =
      before?.signedIn !== navigation.signedIn ||
      before.user !== navigation.user;
    if (changed) this.show({});
  }

  get view(): AppView {
    return this.current;
  }

  show(change: Partial<AppView>) {
    this.current = {...this.current, ...change};
    for (const listener of this.listeners) listener();
  }

  attachReorder = (reorder: ReorderHandle | null) => {
    this.reorder = reorder;
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

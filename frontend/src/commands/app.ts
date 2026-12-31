import {EditorController} from '../editor/controller';
import type {Reorder, ReorderHandle} from '../reorder/Reorder';

export type DialogName = 'palette' | 'shortcuts' | 'startOver';
export type Screen = 'write' | 'reorder';

export interface AppView {
  dialog: DialogName | null;
  scratchpad: boolean;
  /** The screen that has the keys. */
  screen: Screen;
  /** The screen on top. During a switch this is still the old one. */
  shown: Screen;
}

/** What commands act on. `useAppView` renders again when `view` changes. */
export class AppContext {
  readonly editor = new EditorController(command => command.run(this));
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

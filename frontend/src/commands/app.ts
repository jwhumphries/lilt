import {EditorController} from '../editor/controller';

export type DialogName = 'palette' | 'shortcuts' | 'startOver';

/** What is open around the lyrics. */
export interface AppView {
  dialog: DialogName | null;
  scratchpad: boolean;
}

/** What commands act on. `useAppView` renders again when `view` changes. */
export class AppContext {
  readonly editor = new EditorController(command => command.run(this));
  private current: AppView = {dialog: null, scratchpad: false};
  private readonly listeners = new Set<() => void>();

  get view(): AppView {
    return this.current;
  }

  show(change: Partial<AppView>) {
    this.current = {...this.current, ...change};
    for (const listener of this.listeners) listener();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

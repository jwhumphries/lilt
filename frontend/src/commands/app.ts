import {EditorController} from '../editor/controller';

export type DialogName = 'palette' | 'shortcuts' | 'startOver';

/** What commands act on. */
export interface AppContext {
  editor: EditorController;
  openDialog: (name: DialogName) => void;
}

export function createApp(openDialog: AppContext['openDialog']): AppContext {
  const app: AppContext = {
    editor: new EditorController(command => command.run(app)),
    openDialog,
  };
  return app;
}

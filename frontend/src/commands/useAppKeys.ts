import {useEffect} from 'react';
import {matchesKey} from '../editor/keys';
import type {AppContext} from './app';
import {commands, isAvailable} from './registry';

/** Runs commands by key, wherever the focus is. An open dialog blocks them. */
export function useAppKeys(app: AppContext) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = commands.find(({key}) => key && matchesKey(event, key));
      if (!command) return;
      event.preventDefault();
      event.stopPropagation();
      // Holding a key down must not send line after line.
      if (event.repeat || app.view.dialog !== null) return;
      if (isAvailable(command, app)) command.run(app);
    };
    // Capturing, so that these win over vim and the browser's own shortcuts.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [app]);
}

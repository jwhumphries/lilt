import {useEffect} from 'react';
import {matchesKey} from '../editor/keys';
import type {AppContext} from './app';
import {commands} from './registry';

/** Runs commands by key, wherever the focus is. An open dialog blocks them. */
export function useAppKeys(app: AppContext, blocked: boolean) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const command = commands.find(({key}) => key && matchesKey(event, key));
      if (!command) return;
      event.preventDefault();
      event.stopPropagation();
      if (!blocked) command.run(app);
    };
    // Capturing, so that these win over vim and the browser's own shortcuts.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [app, blocked]);
}

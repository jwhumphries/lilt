import {useSyncExternalStore} from 'react';
import type {AppContext, AppView} from './app';

export function useAppView(app: AppContext): AppView {
  return useSyncExternalStore(app.subscribe, () => app.view);
}

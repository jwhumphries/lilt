import {useSyncExternalStore} from 'react';
import {
  getSettings,
  subscribeSettings,
  updateSettings,
} from '../storage/settings';
import type {Settings} from '../storage/settings';

export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const settings = useSyncExternalStore(subscribeSettings, getSettings);
  return [settings, updateSettings];
}

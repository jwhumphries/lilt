import {useSyncExternalStore} from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'lilt-theme';

const THEME_CHANGE_EVENT = 'themechange';

function getStoredTheme(): Theme {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  )
    return 'dark';
  return 'light';
}

function getServerTheme(): Theme {
  return 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

function subscribeToTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
  };
}

export function useTheme() {
  return useSyncExternalStore(subscribeToTheme, getStoredTheme, getServerTheme);
}

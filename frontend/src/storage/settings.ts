export type OverlayId =
  | 'rhyme'
  | 'lineSyllables'
  | 'wordSyllables'
  | 'words'
  | 'alliteration'
  | 'stress';

export type ThemeSetting = 'light' | 'dark' | 'system';

export interface Settings {
  v: 1;
  theme: ThemeSetting;
  vim: boolean;
  overlays: Record<OverlayId, boolean>;
}

// index.html reads the same key and theme names before first paint.
const storageKey = 'lilt:settings';
const themeNames = {light: 'lilt', dark: 'lilt-dark'};

export const defaultSettings: Settings = {
  v: 1,
  theme: 'system',
  vim: false,
  overlays: {
    rhyme: true,
    lineSyllables: true,
    wordSyllables: false,
    words: false,
    alliteration: false,
    stress: false,
  },
};

const listeners = new Set<() => void>();
let current = parseSettings(readRaw());
applyTheme(current.theme);

window.addEventListener('storage', event => {
  // The key is null when another tab clears all storage.
  if (event.key === storageKey || event.key === null) {
    publish(parseSettings(event.newValue));
  }
});

export function getSettings(): Settings {
  return current;
}

export function updateSettings(patch: Partial<Settings>) {
  const next: Settings = {...current, ...patch, v: 1};
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // The change still applies until the tab closes.
  }
  publish(next);
}

export function subscribeSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(next: Settings) {
  current = next;
  applyTheme(next.theme);
  for (const listener of listeners) listener();
}

// With no data-theme, the stylesheet follows prefers-color-scheme.
function applyTheme(theme: ThemeSetting) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = themeNames[theme];
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function parseSettings(raw: string | null): Settings {
  let stored: unknown;
  try {
    stored = JSON.parse(raw ?? 'null');
  } catch {
    return defaultSettings;
  }
  if (!isRecord(stored) || stored.v !== 1) return defaultSettings;

  const overlays = {...defaultSettings.overlays};
  if (isRecord(stored.overlays)) {
    for (const id of Object.keys(overlays) as OverlayId[]) {
      const value = stored.overlays[id];
      if (typeof value === 'boolean') overlays[id] = value;
    }
  }
  return {
    v: 1,
    theme: isTheme(stored.theme) ? stored.theme : defaultSettings.theme,
    vim: typeof stored.vim === 'boolean' ? stored.vim : defaultSettings.vim,
    overlays,
  };
}

function isTheme(value: unknown): value is ThemeSetting {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

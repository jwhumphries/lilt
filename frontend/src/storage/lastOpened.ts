const storageKey = 'lilt:last';

interface LastOpened {
  userId: number;
  id: number;
}

/** The document last opened in this browser, whoever is signed in. */
export function lastOpened(): LastOpened | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '');
    return isLastOpened(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberOpened(last: LastOpened) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(last));
  } catch {
    // The newest document opens instead.
  }
}

function isLastOpened(value: unknown): value is LastOpened {
  if (typeof value !== 'object' || value === null) return false;
  const {userId, id} = value as Record<string, unknown>;
  return typeof userId === 'number' && typeof id === 'number';
}

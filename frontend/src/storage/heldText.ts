import {textOf} from './text';
import type {DocumentText} from './text';

/** Text the server has not confirmed yet, under `lilt:doc:<id>`. */
export interface HeldText extends DocumentText {
  v: 1;
  userId: number;
  /** The server's revision that this text grew from. */
  revision: number;
  /** Fingerprints of that revision's text and of every text sent since. */
  grewFrom: string[];
  /** Set for a moment before removal, to tell other tabs the new revision. */
  saved?: boolean;
}

export const heldKey = (id: number | '') => `lilt:doc:${id}`;

export function readHeld(key: string, userId: number): HeldText | null {
  try {
    return parseHeld(localStorage.getItem(key), userId);
  } catch {
    return null;
  }
}

/** Another user's text is never returned. */
export function parseHeld(raw: string | null, userId: number): HeldText | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null');
    return isHeld(value) && value.userId === userId ? value : null;
  } catch {
    return null;
  }
}

/** False when the browser would not store it. */
export function writeHeld(key: string, held: Omit<HeldText, 'v'>): boolean {
  const {userId, revision, grewFrom, saved} = held;
  const value: HeldText = {
    v: 1,
    userId,
    revision,
    grewFrom,
    saved,
    ...textOf(held),
  };
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function dropHeld(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage is blocked, so nothing was held either.
  }
}

/** Whether this browser holds text of this user that the server lacks. */
export function holdsText(userId: number): boolean {
  try {
    return Object.keys(localStorage).some(key => {
      const held = key.startsWith(heldKey('')) && readHeld(key, userId);
      return held && !held.saved;
    });
  } catch {
    return false;
  }
}

/** For an account that is gone. */
export function dropHeldOf(userId: number) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(heldKey('')) && readHeld(key, userId)) dropHeld(key);
    }
  } catch {
    // Storage is blocked, so nothing was held either.
  }
}

/** Where tabs that could not share `heldKey(id)` put their text. */
export function strayKeys(id: number): string[] {
  try {
    const prefix = `${heldKey(id)}:`;
    return Object.keys(localStorage).filter(key => key.startsWith(prefix));
  } catch {
    return [];
  }
}

function isHeld(value: unknown): value is HeldText {
  if (typeof value !== 'object' || value === null) return false;
  const held = value as Record<string, unknown>;
  return (
    held.v === 1 &&
    typeof held.userId === 'number' &&
    typeof held.revision === 'number' &&
    typeof held.title === 'string' &&
    typeof held.content === 'string' &&
    typeof held.scratchpad === 'string' &&
    Array.isArray(held.grewFrom)
  );
}

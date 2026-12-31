import type {SaveState, StoreEvents, TextStore} from './store';
import {sameText, textOf} from './text';
import type {DocumentText} from './text';

export interface Draft extends DocumentText {
  v: 1;
  updatedAt: string;
  /** Set when a document is about to be made from exactly this text. */
  clientKey?: string;
}

interface DraftSaverOptions {
  onStatus: (status: 'saved' | 'failed') => void;
  onExternalChange: (draft: Draft) => void;
}

interface DraftSaver {
  update: (draft: DocumentText) => void;
  /** False when the last change could not be stored. */
  flush: () => boolean;
  dispose: () => void;
}

const storageKey = 'lilt:draft';
const corruptKey = 'lilt:draft:corrupt';
const saveDelay = 300;

export function loadDraft(): Draft | null {
  const raw = readRaw();
  if (raw === null) return null;
  const draft = parseDraft(raw);
  if (!draft) setAside(raw);
  return draft;
}

export interface DraftStore extends TextStore {
  kind: 'draft';
  saveNow: () => boolean;
}

/** False when the browser would not store it. */
export function storeDraft(draft: Draft): boolean {
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft() {
  localStorage.removeItem(storageKey);
}

export function createDraftStore(): DraftStore {
  let text = textOf(loadDraft() ?? {title: '', content: '', scratchpad: ''});
  let saver: DraftSaver | null = null;
  let state: SaveState = {
    progress: null,
    message: null,
    atRisk: false,
    needs: null,
  };

  function start({onText, onState}: StoreEvents) {
    const started = createDraftSaver({
      onStatus: status => {
        state = {...state, atRisk: status === 'failed'};
        onState();
      },
      onExternalChange: draft => {
        text = textOf(draft);
        onText(text);
      },
    });
    saver = started;
    return () => {
      started.dispose();
      saver = null;
    };
  }

  return {
    kind: 'draft',
    get text() {
      return text;
    },
    get state() {
      return state;
    },
    start,
    update: next => {
      text = next;
      saver?.update(next);
    },
    saveNow: () => saver?.flush() ?? true,
  };
}

export function createDraftSaver({
  onStatus,
  onExternalChange,
}: DraftSaverOptions): DraftSaver {
  let stored: DocumentText | null = parseDraft(readRaw());
  let unsaved: DocumentText | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function update(draft: DocumentText) {
    clearTimeout(timer);
    // Text that came from another tab comes back here once the editor shows
    // it. Saving it again would bounce between the tabs forever.
    if (stored && sameText(draft, stored)) {
      if (unsaved) onStatus('saved');
      unsaved = null;
      return;
    }
    unsaved = draft;
    timer = setTimeout(flush, saveDelay);
  }

  function flush(): boolean {
    clearTimeout(timer);
    if (!unsaved) return true;
    // Without a clientKey: that belongs to the text it was made for.
    const draft: Draft = {
      v: 1,
      ...textOf(unsaved),
      updatedAt: new Date().toISOString(),
    };
    if (!storeDraft(draft)) {
      onStatus('failed');
      return false;
    }
    stored = draft;
    unsaved = null;
    onStatus('saved');
    return true;
  }

  function receive(raw: string | null) {
    const incoming = parseDraft(raw);
    const changed = incoming && !(stored && sameText(incoming, stored));
    stored = incoming;
    if (changed && !unsaved) onExternalChange(incoming);
  }

  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) receive(event.newValue);
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') flush();
  }

  // A page restored from the back/forward cache missed any storage events.
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) receive(readRaw());
  }

  window.addEventListener('storage', onStorage);
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', onPageShow);
  document.addEventListener('visibilitychange', onVisibilityChange);

  function dispose() {
    flush();
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pagehide', flush);
    window.removeEventListener('pageshow', onPageShow);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  return {update, flush, dispose};
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

// Moving instead of copying leaves room for the text when storage is full.
function setAside(raw: string) {
  try {
    localStorage.removeItem(storageKey);
    localStorage.setItem(corruptKey, raw);
  } catch {
    try {
      localStorage.setItem(storageKey, raw);
    } catch {
      console.error('Could not keep the unreadable draft.');
    }
  }
}

function parseDraft(raw: string | null): Draft | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isDraft(value) ? value : null;
  } catch {
    return null;
  }
}

function isDraft(value: unknown): value is Draft {
  if (typeof value !== 'object' || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    draft.v === 1 &&
    typeof draft.title === 'string' &&
    typeof draft.content === 'string' &&
    typeof draft.scratchpad === 'string' &&
    typeof draft.updatedAt === 'string'
  );
}

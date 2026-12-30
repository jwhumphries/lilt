export interface Draft {
  v: 1;
  title: string;
  content: string;
  scratchpad: string;
  updatedAt: string;
}

type DraftText = Omit<Draft, 'v' | 'updatedAt'>;

interface DraftSaverOptions {
  onStatus: (status: 'saved' | 'failed') => void;
  onExternalChange: (draft: Draft) => void;
}

interface DraftSaver {
  update: (draft: DraftText) => void;
  flush: () => void;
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

export function createDraftSaver({
  onStatus,
  onExternalChange,
}: DraftSaverOptions): DraftSaver {
  let stored: DraftText | null = parseDraft(readRaw());
  let unsaved: DraftText | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function update(draft: DraftText) {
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

  function flush() {
    clearTimeout(timer);
    if (!unsaved) return;
    const {title, content, scratchpad} = unsaved;
    const draft: Draft = {
      v: 1,
      title,
      content,
      scratchpad,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {
      onStatus('failed');
      return;
    }
    stored = draft;
    unsaved = null;
    onStatus('saved');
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

function sameText(a: DraftText, b: DraftText) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.scratchpad === b.scratchpad
  );
}

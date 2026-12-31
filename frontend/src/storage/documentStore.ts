import {
  conflictIn,
  createDocument,
  isPassing,
  isStatus,
  saveDocument,
  waitReason,
} from '../api/document';
import type {SavedText} from '../api/document';
import {ApiError} from '../api/client';
import type {Document} from '../api/types';
import {
  dropHeld,
  heldKey,
  holdsText,
  parseHeld,
  readHeld,
  strayKeys,
  writeHeld,
} from './heldText';
import type {HeldText} from './heldText';
import type {SaveState, StoreEvents, TextStore} from './store';
import {copyTitle, fingerprint, randomKey, sameText, textOf} from './text';
import type {DocumentText} from './text';

const holdDelay = 300;
const saveDelay = 2000;
const maxSaveDelay = 10_000;
const retryDelays = [2000, 4000, 8000, 30_000];
const saveTimeout = 30_000;

const messages = {
  offline: 'Offline. Kept in this browser.',
  signedOut:
    'You were signed out. Your text is kept in this browser. Sign in again to save it.',
  deleted: 'This document was deleted. Your text is kept in this browser.',
  conflict: 'This document was also changed somewhere else.',
};

interface DocumentStoreOptions extends PageEvents {
  userId: number;
  document: Document;
}

/** What the page does about it. They belong to one session. */
interface PageEvents {
  onSaved: (id: number, saved: SavedText) => void;
  onCreated: (document: Document) => void;
  onSignedOut: () => void;
}

export interface DocumentStore extends TextStore {
  kind: 'document';
  readonly unsaved: boolean;
  /** For a page that opens this store again. */
  attach: (page: PageEvents) => void;
  /** What the server has now, from a refetch. */
  receive: (document: Document) => void;
  /** In a conflict: saves this text over the other, which becomes a copy. */
  keepMine: () => Promise<void>;
  /** In a conflict: shows the other text. This one becomes a copy. */
  loadOther: () => Promise<void>;
  /** For a deleted document. Null when it failed. */
  saveAsNew: () => Promise<Document | null>;
}

// A document left with unsaved text goes on saving, and opening it again
// must find that same store: two would conflict with each other.
const running = new Map<string, DocumentStore>();

export function openDocumentStore(options: DocumentStoreOptions) {
  const key = storeKey(options.userId, options.document.id);
  const store = running.get(key);
  store?.attach(options);
  return store ?? createDocumentStore(options);
}

/** Whether signing out now would leave text that is not on the server. */
export function hasUnsavedText(userId: number): boolean {
  const stores = Array.from(running.entries());
  return (
    holdsText(userId) ||
    stores.some(([key, store]) => key.startsWith(`${userId}:`) && store.unsaved)
  );
}

function storeKey(userId: number, id: number) {
  return `${userId}:${id}`;
}

function createDocumentStore({
  userId,
  document: opened,
  ...options
}: DocumentStoreOptions): DocumentStore {
  let page: PageEvents = options;
  const {id} = opened;
  const sharedKey = heldKey(id);
  const strayKey = `${sharedKey}:${randomKey()}`;

  // The server's text, as far as this tab knows, and the text on the screen.
  let server: DocumentText & {revision: number} = opened;
  let current = textOf(opened);
  /** The server's newer text, when the writer has to choose. */
  let other: Document | null = null;

  /**
   * Texts since `server` that this one grew from. When one of them turns up on
   * the server or in localStorage, nothing is lost by replacing it.
   */
  let ancestors = new Set([fingerprint(opened)]);
  /** For the held text: see `HeldText`. */
  let grewFrom = [fingerprint(opened)];
  /** A save got no answer, so the server may have a text that is not `server`. */
  let unanswered = false;
  let heldPrint: string | null = null;

  let sending = false;
  let choosing = false;
  let copyProblem: string | null = null;
  let problem: 'offline' | 'waiting' | 'signedOut' | 'deleted' | null = null;
  let waitsFor: string | null = null;
  let refusal: string | null = null;
  let failures = 0;
  let retryAt = 0;

  let changedAt = 0;
  let waitingSince: number | null = null;
  /** Typed here, rather than received from another tab, which saves it. */
  let typedHere = false;
  let unheld = false;
  let holdFailed = false;
  /** Another tab holds different text, so this one uses `strayKey`. */
  let apart = false;

  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let calmTimer: ReturnType<typeof setTimeout> | undefined;
  let events: StoreEvents | null = null;
  let listening = false;
  let state = nextState();

  restore();

  function restore() {
    const held = readHeld(sharedKey, userId);
    if (!held || held.saved || sameText(held, opened)) return;
    current = textOf(held);
    grewFrom = held.grewFrom;
    if (
      held.revision !== opened.revision &&
      !held.grewFrom.includes(fingerprint(opened))
    ) {
      other = opened;
      server = {...textOf(opened), revision: held.revision};
      ancestors.clear();
    }
    remember(held);
    typedHere = true;
    state = nextState();
  }

  function remember(held: DocumentText & {grewFrom: string[]}) {
    heldPrint = fingerprint(held);
    for (const print of [...held.grewFrom, heldPrint]) ancestors.add(print);
  }

  function rebase(next: DocumentText & {revision: number}) {
    server = {...textOf(next), revision: next.revision};
    grewFrom = [fingerprint(next)];
    unanswered = false;
    ancestors = new Set(grewFrom);
    if (heldPrint) ancestors.add(heldPrint);
    failures = 0;
    problem = null;
  }

  function unsaved() {
    return unanswered || !sameText(current, server);
  }

  function update(text: DocumentText) {
    if (sameText(text, current)) return;
    current = textOf(text);
    typedHere = true;
    unheld = true;
    refusal = null;
    if (other && sameText(current, other)) {
      rebase(other);
      other = null;
    }
    if (!unsaved() && !sending) {
      settle();
    } else {
      changedAt = Date.now();
      waitingSince ??= changedAt;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(hold, holdDelay);
      schedule();
    }
    refresh();
  }

  function hold() {
    clearTimeout(holdTimer);
    if (!unsaved() && !sending) return;
    const held = readHeld(sharedKey, userId);
    apart =
      held !== null &&
      !held.saved &&
      !sameText(held, current) &&
      !ancestors.has(fingerprint(held));
    const written = writeHeld(apart ? strayKey : sharedKey, {
      ...current,
      userId,
      revision: server.revision,
      grewFrom,
    });
    holdFailed = !written;
    if (written) {
      unheld = false;
      const print = fingerprint(current);
      ancestors.add(print);
      if (!apart) {
        heldPrint = print;
        dropHeld(strayKey);
      }
    }
    refresh();
  }

  function canSave() {
    return (
      unsaved() &&
      !sending &&
      !choosing &&
      !other &&
      refusal === null &&
      problem !== 'deleted'
    );
  }

  function schedule() {
    clearTimeout(saveTimer);
    if (!canSave() || !typedHere) return;
    const now = Date.now();
    let due = now;
    if (failures > 0) due = retryAt;
    else if (waitingSince !== null) {
      due = Math.min(changedAt + saveDelay, waitingSince + maxSaveDelay);
    }
    saveTimer = setTimeout(() => void save(), Math.max(0, due - now));
  }

  async function save() {
    clearTimeout(saveTimer);
    if (!canSave()) return;
    const text = current;
    const print = fingerprint(text);
    sending = true;
    waitingSince = null;
    ancestors.add(print);
    if (!grewFrom.includes(print)) grewFrom = [...grewFrom, print];
    // Written first, so that a reload knows what may have reached the server.
    if (typedHere) hold();
    refresh();

    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), saveTimeout);
    try {
      const saved = await saveDocument(id, text, server.revision, abort.signal);
      sending = false;
      // Another tab may have told us of a later save in the meantime.
      if (saved.revision >= server.revision) rebase(saved);
      page.onSaved(id, saved);
    } catch (error) {
      sending = false;
      fail(error, text);
    } finally {
      clearTimeout(timeout);
    }
    goOn();
  }

  function goOn() {
    if (!unsaved()) settle();
    else {
      if (typedHere) hold();
      const leaving = !events || document.visibilityState === 'hidden';
      if (leaving && typedHere && failures === 0) void save();
      else schedule();
    }
    refresh();
  }

  function fail(error: unknown, text: DocumentText) {
    const newer = conflictIn(error);
    if (newer) {
      meet(newer);
      return;
    }
    if (isStatus(error, 404)) {
      problem = 'deleted';
      unanswered = false;
      return;
    }
    if (isStatus(error, 401)) {
      problem = 'signedOut';
      // Once left, this must not disturb someone who is signing in.
      if (events) page.onSignedOut();
    } else if (error instanceof ApiError && !isPassing(error)) {
      if (sameText(text, current)) refusal = error.message;
      problem = null;
      failures = 0;
      return;
    } else {
      waitsFor = waitReason(error);
      problem = waitsFor === null ? 'offline' : 'waiting';
      if (waitsFor === null) unanswered = true;
    }
    retryAt = Date.now() + retryDelays[Math.min(failures, 3)]!;
    failures += 1;
  }

  /** The server has a newer revision than the one this text grew from. */
  function meet(newer: Document) {
    unanswered = false;
    if (sameText(newer, current) || ancestors.has(fingerprint(newer))) {
      rebase(newer);
    } else if (unsaved()) {
      other = newer;
      failures = 0;
      problem = null;
    } else {
      show(newer);
    }
  }

  function show(document: Document) {
    rebase(document);
    const changed = !sameText(document, current);
    current = textOf(document);
    typedHere = false;
    if (changed) events?.onText(current);
  }

  /** The server has confirmed the text on the screen. */
  function settle() {
    clearTimeout(holdTimer);
    clearTimeout(saveTimer);
    waitingSince = null;
    unheld = false;
    holdFailed = false;
    failures = 0;
    if (problem !== 'deleted') problem = null;
    apart = false;
    dropHeld(strayKey);
    const held = readHeld(sharedKey, userId);
    const ours = held && ancestors.has(fingerprint(held));
    if (ours) {
      if (!held.saved) {
        writeHeld(sharedKey, {
          ...current,
          userId,
          revision: server.revision,
          grewFrom: [],
          saved: true,
        });
      }
      dropHeld(sharedKey);
    }
    finish();
  }

  /** Follows another tab of this browser. */
  function follow(held: HeldText) {
    if (unheld || apart) return;
    if (held.saved && held.revision < server.revision) return;
    remember(held);
    if (held.saved) {
      rebase(held);
      other = null;
      refusal = null;
    }
    const changed = !sameText(held, current);
    current = textOf(held);
    typedHere = false;
    clearTimeout(saveTimer);
    if (changed) {
      refusal = null;
      events?.onText(current);
    }
    if (!unsaved() && !sending) settle();
    refresh();
  }

  function receive(document: Document) {
    if (sending || choosing || document.revision <= server.revision) return;
    if (other) {
      if (document.revision <= other.revision) return;
      other = null;
    } else if (unsaved()) {
      // The next save finds out.
      return;
    }
    meet(document);
    goOn();
  }

  async function choose<T>(run: () => Promise<T>): Promise<T | null> {
    if (choosing) return null;
    choosing = true;
    copyProblem = null;
    refresh();
    try {
      return await run();
    } catch (error) {
      copyProblem = whyNoCopy(error);
      if (isStatus(error, 401)) {
        problem = 'signedOut';
        page.onSignedOut();
      }
      return null;
    } finally {
      choosing = false;
      goOn();
    }
  }

  async function keepMine() {
    const theirs = other;
    if (!theirs) return;
    await choose(async () => {
      page.onCreated(await createCopy(theirs, copyTitle(theirs.title)));
      if (other !== theirs) return;
      other = null;
      rebase(theirs);
      waitingSince = null;
      typedHere = true;
    });
  }

  async function loadOther() {
    const theirs = other;
    if (!theirs) return;
    await choose(async () => {
      await moveOut(copyTitle);
      if (other !== theirs) return;
      other = null;
      show(theirs);
    });
  }

  function saveAsNew() {
    return choose(async () => {
      const document = await moveOut(title => title);
      server = {...current, revision: server.revision};
      return document;
    });
  }

  /** Puts this text in a new document, with what is typed in the meantime. */
  async function moveOut(newTitle: (title: string) => string) {
    let moved = current;
    let copy = await createCopy(moved, newTitle(moved.title));
    while (!sameText(moved, current)) {
      moved = current;
      const text = {...moved, title: newTitle(moved.title)};
      copy = {...copy, ...(await saveDocument(copy.id, text, copy.revision))};
    }
    page.onCreated(copy);
    return copy;
  }

  function refresh() {
    const next = nextState();
    clearTimeout(calmTimer);
    const calmAt = changedAt + saveDelay;
    if (next.progress === 'Saved' && Date.now() < calmAt) {
      // A save in the middle of typing must not flash "Saved".
      next.progress = 'Saving';
      calmTimer = setTimeout(refresh, calmAt - Date.now());
    }
    const same = (Object.keys(next) as Array<keyof SaveState>).every(
      key => next[key] === state[key],
    );
    if (same) return;
    state = next;
    events?.onState();
  }

  function nextState(): SaveState {
    const message = choosing ? null : currentMessage();
    const saving = choosing || sending || unsaved();
    return {
      progress: message ? null : saving ? 'Saving' : 'Saved',
      message,
      atRisk: message !== null && holdFailed,
      needs: choosing ? null : currentNeed(),
    };
  }

  function currentMessage() {
    if (problem === 'signedOut') return messages.signedOut;
    if (copyProblem && (other || problem === 'deleted')) return copyProblem;
    if (other) return messages.conflict;
    if (refusal !== null) {
      return `Not saved: ${refusal}. Your text is kept in this browser.`;
    }
    if (problem === 'waiting') {
      return `Not saved yet: ${waitsFor}. Your text is kept in this browser.`;
    }
    return problem && messages[problem];
  }

  function currentNeed() {
    if (problem === 'signedOut') return 'signIn';
    if (problem === 'deleted') return 'newDocument';
    return other ? 'choice' : null;
  }

  function onStorage({key, newValue}: StorageEvent) {
    if (key !== sharedKey) return;
    const held = parseHeld(newValue, userId);
    if (held) follow(held);
  }

  function saveNow() {
    changedAt = 0;
    onHide();
  }

  function onHide() {
    if (typedHere) hold();
    void save();
  }

  function onBlur() {
    if (unheld) hold();
  }

  function onWake() {
    if (!unsaved()) return;
    // Also for text that another tab left behind.
    typedHere = true;
    if (other) problem = null;
    if (failures > 0) void save();
    else schedule();
    refresh();
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') onHide();
    else onWake();
  }

  // A page restored from the back/forward cache missed any storage events.
  function onPageShow(event: PageTransitionEvent) {
    const held = event.persisted && readHeld(sharedKey, userId);
    if (held) follow(held);
  }

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (holdFailed && unsaved()) event.preventDefault();
  }

  function listen(on: boolean) {
    if (on === listening) return;
    listening = on;
    const change = on ? 'addEventListener' : 'removeEventListener';
    window[change]('storage', onStorage as EventListener);
    window[change]('pagehide', onHide);
    window[change]('pageshow', onPageShow as EventListener);
    window[change]('blur', onBlur);
    window[change]('focus', onWake);
    window[change]('online', onWake);
    window[change]('beforeunload', onBeforeUnload);
    document[change]('visibilitychange', onVisibilityChange);
  }

  function finish() {
    if (events || unsaved() || sending || choosing) return;
    listen(false);
    running.delete(storeKey(userId, id));
  }

  function start(next: StoreEvents) {
    events = next;
    running.set(storeKey(userId, id), store);
    listen(true);
    problem = null;
    void rescueStrays();
    if (unsaved()) {
      typedHere = true;
      void save();
    } else {
      settle();
    }
    refresh();
    return () => {
      events = null;
      onHide();
      finish();
    };
  }

  async function rescueStrays() {
    for (const key of strayKeys(id)) {
      const held = key === strayKey ? null : readHeld(key, userId);
      if (!held) continue;
      try {
        if (!sameText(held, server)) {
          page.onCreated(await createCopy(held, copyTitle(held.title)));
        }
        const now = readHeld(key, userId);
        if (now && sameText(now, held)) dropHeld(key);
      } catch {
        // It stays for the next time.
      }
    }
  }

  const store: DocumentStore = {
    kind: 'document',
    get unsaved() {
      return unsaved();
    },
    get text() {
      return current;
    },
    get state() {
      return state;
    },
    start,
    attach: next => {
      page = next;
    },
    update,
    saveNow,
    receive,
    keepMine,
    loadOther,
    saveAsNew,
  };
  return store;
}

function whyNoCopy(error: unknown) {
  const reason = isStatus(error, 422) ? error.message : waitReason(error);
  return reason === null
    ? 'The copy could not be saved, so nothing was replaced.'
    : `The copy could not be saved: ${reason}. Nothing was replaced.`;
}

/** Creates a document from text, once however often it is tried. */
export async function createCopy(
  text: DocumentText,
  title: string,
): Promise<Document> {
  const copy = {...textOf(text), title};
  const document = await createDocument({
    ...copy,
    clientKey: `copy-${fingerprint(copy)}`,
  });
  if (sameText(document, copy)) return document;
  // That one has been edited since, so it no longer holds this text.
  return createDocument({...copy, clientKey: randomKey()});
}

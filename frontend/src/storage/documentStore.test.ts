import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Document} from '../api/types';
import {FakeServer} from '../test/fakeServer';
import type {DocumentStore} from './documentStore';
import type {HeldText} from './heldText';

const key = 'lilt:doc:1';
const real = localStorage;
let server: FakeServer;
let writes: Array<string | null>;
let visibility: DocumentVisibilityState;
const closers: Array<() => void> = [];

/** A browser tab: its own module, listeners and screen, but shared storage. */
async function openTab(document = server.documents.get(1)!, userId = 1) {
  vi.resetModules();
  const {openDocumentStore} = await import('./documentStore');
  const listeners = new Map<string, EventListener>();
  const listen = (type: string, listener: unknown) => {
    listeners.set(type, listener as EventListener);
  };
  const onSaved = vi.fn();
  const onSignedOut = vi.fn();
  const onCreated = vi.fn<(document: Document) => void>();
  const options = {userId, document, onSaved, onCreated, onSignedOut};
  const store = openDocumentStore(options);
  const states: string[] = [];
  const tab = {
    store,
    onSignedOut,
    onCreated,
    states,
    screen: store.text.content,
    stop: () => {},
    start(next: DocumentStore = store) {
      const spies = [
        vi.spyOn(window, 'addEventListener').mockImplementation(listen),
        vi
          .spyOn(globalThis.document, 'addEventListener')
          .mockImplementation(listen),
      ];
      tab.screen = next.text.content;
      tab.stop = next.start({
        onText: ({content}) => {
          tab.screen = content;
          // The editor reports it back.
          next.update({...next.text, content});
        },
        onState: () => states.push(next.state.progress ?? next.state.message!),
      });
      for (const spy of spies) spy.mockRestore();
    },
    reopen: (latest: Document, page = {}) =>
      openDocumentStore({...options, document: latest, ...page}),
    type(content: string) {
      tab.screen = content;
      store.update({...store.text, content});
    },
    fire(type: string, event: Event = new Event(type)) {
      listeners.get(type)?.(event);
    },
    hide() {
      visibility = 'hidden';
      tab.fire('visibilitychange');
    },
    show() {
      visibility = 'visible';
      tab.fire('visibilitychange');
    },
    /** Storage events for what the other tab wrote since the last call. */
    hear() {
      for (const newValue of writes.splice(0)) {
        tab.fire('storage', new StorageEvent('storage', {key, newValue}));
      }
    },
  };
  tab.start();
  await wait(0);
  closers.push(() => tab.stop());
  return tab;
}

function wait(ms: number) {
  return vi.advanceTimersByTimeAsync(ms);
}

function held(name = key) {
  return JSON.parse(real.getItem(name) ?? 'null') as HeldText | null;
}

function hold(content: string, more: Partial<HeldText> = {}) {
  const value = {
    ...{v: 1, userId: 1, title: '', content, scratchpad: '', revision: 1},
    ...{grewFrom: [], ...more},
  };
  real.setItem(key, JSON.stringify(value));
}

function stubStorage(setItem?: () => never) {
  const storage = {
    getItem: (name: string) => real.getItem(name),
    setItem: (name: string, value: string) => {
      setItem?.();
      real.setItem(name, value);
      if (name === key) writes.push(value);
    },
    removeItem: (name: string) => {
      real.removeItem(name);
      if (name === key) writes.push(null);
    },
  };
  // `Object.keys(localStorage)` lists what is stored.
  vi.stubGlobal(
    'localStorage',
    new Proxy(storage, {
      ownKeys: () => Object.keys(real),
      getOwnPropertyDescriptor: () => ({enumerable: true, configurable: true}),
    }),
  );
}

function full(): never {
  throw new DOMException('full', 'QuotaExceededError');
}

const content = (id = 1) => server.documents.get(id)?.content;
const puts = () => server.sent('PUT');

beforeEach(() => {
  vi.useFakeTimers();
  real.clear();
  writes = [];
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  );
  server = new FakeServer();
  server.add({content: 'one'});
  stubStorage();
});

afterEach(() => {
  for (const close of closers.splice(0)) close();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('saving', () => {
  it('saves 2 s after the last change and keeps nothing behind', async () => {
    const tab = await openTab();
    tab.type('one t');
    await wait(1999);
    tab.type('one two');
    await wait(1999);
    expect(puts()).toHaveLength(0);
    await wait(1);
    expect(content()).toBe('one two');
    expect(held()).toBeNull();
    expect(tab.states).toEqual(['Saving', 'Saved']);
  });

  it('saves every 10 s during steady typing, without flicker', async () => {
    const tab = await openTab();
    for (let i = 0; i < 25; i++) {
      tab.type(`one ${i}`);
      await wait(1000);
    }
    expect(puts()).toHaveLength(2);
    expect(tab.states).toEqual(['Saving']);
  });

  it('holds the text in the browser after 300 ms, with its revision', async () => {
    const tab = await openTab();
    tab.type('one two');
    await wait(300);
    expect(held()).toMatchObject({
      ...{userId: 1, revision: 1, content: 'one two'},
    });
  });

  it('sends one save at a time, then what was typed during it', async () => {
    const tab = await openTab();
    let answer = () => {};
    let answerNext = () => {};
    server.next(
      new Promise<void>(resolve => (answer = resolve)),
      new Promise<void>(resolve => (answerNext = resolve)),
    );
    tab.type('one two');
    await wait(2000);
    tab.type('one two three');
    await wait(5000);
    expect(puts()).toHaveLength(1);
    expect(held()?.content).toBe('one two three');

    answer();
    await wait(0);
    expect(held()).toMatchObject({content: 'one two three', revision: 2});
    answerNext();
    await wait(1);
    expect(content()).toBe('one two three');
    expect(held()).toBeNull();
  });

  it.each(['pagehide', 'hidden'])('saves at once on %s', async how => {
    const tab = await openTab();
    tab.type('one two');
    if (how === 'hidden') tab.hide();
    else tab.fire('pagehide');
    expect(held()?.content).toBe('one two');
    expect(puts()).toMatchObject([{keepalive: true}]);
  });

  it.each([
    ['é'.repeat(32_000), true],
    ['é'.repeat(33_000), false],
  ])('measures bytes, not letters, for keepalive', async (text, keepalive) => {
    const tab = await openTab();
    tab.type(text);
    tab.fire('pagehide');
    expect(puts()[0]?.keepalive).toBe(keepalive);
  });

  it('hidden during a save, sends the rest straight after it', async () => {
    const tab = await openTab();
    let answer = () => {};
    server.next(new Promise<void>(resolve => (answer = resolve)));
    tab.type('one two');
    await wait(2000);
    tab.type('one two three');
    tab.hide();
    expect(held()?.content).toBe('one two three');
    answer();
    await wait(0);
    expect(content()).toBe('one two three');
  });

  it('forgets a change that was taken back', async () => {
    const tab = await openTab();
    tab.type('one two');
    await wait(300);
    tab.type('one');
    await wait(5000);
    expect(puts()).toHaveLength(0);
    expect(held()).toBeNull();
    expect(tab.store.state.progress).toBe('Saved');
  });
});

describe('failures', () => {
  it('retries after 2, 4, 8, then every 30 s, and says so calmly', async () => {
    const tab = await openTab();
    server.down = true;
    tab.type('one two');
    await wait(2000);
    const expected = [2000, 4000, 8000, 30_000, 30_000];
    for (const [index, delay] of expected.entries()) {
      await wait(delay - 1);
      expect(puts()).toHaveLength(index + 1);
      await wait(1);
      expect(puts()).toHaveLength(index + 2);
    }
    expect(tab.states).toEqual(['Saving', 'Offline. Kept in this browser.']);
    expect(held()?.content).toBe('one two');
  });

  it.each([
    [429, 'you have saved a lot today: saving goes on tomorrow'],
    [503, 'Lilt is out of room for now'],
  ])('%d: says why, and goes on trying', async (status, message) => {
    const tab = await openTab();
    server.next({status, message}, {status, message});
    tab.type('one two');
    await wait(4000);
    expect(puts()).toHaveLength(2);
    expect(tab.states).toEqual([
      'Saving',
      `Not saved yet: ${message}. Your text is kept in this browser.`,
    ]);
    expect(held()?.content).toBe('one two');
    await wait(4000);
    expect(content()).toBe('one two');
    expect(tab.store.state.message).toBeNull();
  });

  it('refused after waiting: keeps to the usual pace', async () => {
    const tab = await openTab();
    server.next(
      {status: 503, message: 'Lilt is out of room for now'},
      {status: 422, message: 'you have reached 1 MB of text'},
    );
    tab.type('one two');
    await wait(4000);
    expect(tab.store.state.message).toMatch(
      /^Not saved: you have reached 1 MB/,
    );
    tab.type('three');
    await wait(1000);
    expect(tab.store.state.message).toBeNull();
    expect(puts()).toHaveLength(2);
    await wait(1000);
    expect(content()).toBe('three');
  });

  it.each(['keepMine', 'loadOther'] as const)(
    '%s says why the copy was not taken',
    async choice => {
      const tab = await openTab();
      server.change(1, {content: 'theirs'});
      tab.type('mine');
      await wait(2000);
      const message = 'you have reached 20 documents: delete some';
      server.next({status: 422, message});
      await tab.store[choice]();
      expect(tab.store.state).toMatchObject({
        message: `The copy could not be saved: ${message}. Nothing was replaced.`,
        needs: 'choice',
      });
      await tab.store[choice]();
      expect(tab.store.state.message).toBeNull();
    },
  );

  it('saves at once when the browser is back online', async () => {
    const tab = await openTab();
    server.down = true;
    tab.type('one two');
    await wait(20_000);
    server.down = false;
    tab.fire('online');
    await wait(0);
    expect(content()).toBe('one two');
    expect(tab.store.state.progress).toBe('Saved');
  });

  it('gives up on a save that never ends, and tries again', async () => {
    const tab = await openTab();
    vi.mocked(fetch).mockImplementationOnce(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error()));
        }),
    );
    tab.type('one two');
    await wait(2000 + 30_000 + 2000);
    expect(content()).toBe('one two');
  });

  it('sees that a save with a lost response was stored', async () => {
    const tab = await openTab();
    server.next('lost response');
    tab.type('one two');
    await wait(4000);
    expect(puts()).toHaveLength(2);
    expect(tab.store.state).toMatchObject({progress: 'Saved', needs: null});
    expect(held()).toBeNull();

    tab.type('one two three');
    await wait(2000);
    expect(content()).toBe('one two three');
  });

  it('is not in conflict when typing went on after a lost response', async () => {
    const tab = await openTab();
    server.next('lost response');
    tab.type('one two');
    await wait(2000);
    tab.type('one two three');
    await wait(2001);
    expect(content()).toBe('one two three');
    expect(tab.store.state.progress).toBe('Saved');
  });

  it('saves a change taken back after a lost response', async () => {
    const tab = await openTab();
    server.next('lost response');
    tab.type('one two');
    await wait(2000);
    expect(content()).toBe('one two');
    tab.type('one');
    expect(tab.store.state.progress).not.toBe('Saved');
    await wait(5000);
    expect(content()).toBe('one');
    expect(tab.store.state.progress).toBe('Saved');
    expect(held()).toBeNull();
  });

  it('is not in conflict on a reload after a lost response', async () => {
    const tab = await openTab();
    server.next('lost response', 'unreachable');
    tab.type('one two');
    await wait(2000);
    tab.type('one two three');
    tab.fire('pagehide');
    server.down = true;
    await wait(0);

    server.down = false;
    const next = await openTab();
    expect(next.screen).toBe('one two three');
    expect(next.store.state.needs).toBeNull();
    expect(content()).toBe('one two three');
  });

  it('signed out: keeps the text and saves after signing in again', async () => {
    const tab = await openTab();
    server.user = null;
    tab.type('one two');
    await wait(2000);
    expect(tab.onSignedOut).toHaveBeenCalled();
    expect(tab.store.state).toMatchObject({needs: 'signIn', progress: null});
    expect(tab.store.state.message).toMatch(/signed out.*Sign in again/);
    expect(held()?.content).toBe('one two');

    server.user = {id: 1};
    tab.fire('focus');
    await wait(0);
    expect(content()).toBe('one two');
    expect(tab.store.state.progress).toBe('Saved');
  });

  it('refused: says why and waits for other text', async () => {
    const tab = await openTab();
    server.next({status: 422, message: 'content is over 200000 bytes'});
    tab.type('too long');
    await wait(120_000);
    tab.fire('online');
    tab.hide();
    tab.show();
    await wait(1000);
    expect(puts()).toHaveLength(1);
    expect(tab.store.state.message).toBe(
      'Not saved: content is over 200000 bytes. Your text is kept in this browser.',
    );
    expect(held()?.content).toBe('too long');

    tab.type('short');
    await wait(2000);
    expect(content()).toBe('short');
  });

  it('warns when neither the server nor the browser has the text', async () => {
    const tab = await openTab();
    stubStorage(full);
    server.down = true;
    tab.type('one two');
    await wait(2000);
    expect(tab.store.state.atRisk).toBe(true);
    const leaving = new Event('beforeunload', {cancelable: true});
    tab.fire('beforeunload', leaving);
    expect(leaving.defaultPrevented).toBe(true);

    server.down = false;
    await wait(2000);
    expect(content()).toBe('one two');
    expect(tab.store.state).toMatchObject({atRisk: false, progress: 'Saved'});
  });

  it('deleted elsewhere: offers a new document with all of the text', async () => {
    const tab = await openTab();
    server.documents.delete(1);
    server.documents.set(9, {...server.add(), id: 9});
    server.documents.delete(1);
    tab.type('one two');
    await wait(60_000);
    expect(puts()).toHaveLength(1);
    expect(tab.store.state.needs).toBe('newDocument');

    const saving = tab.store.saveAsNew();
    tab.type('one two three');
    await wait(0);
    const created = await saving;
    expect(content(created!.id)).toBe('one two three');
  });
});

describe('leaving and coming back', () => {
  it('tells whether there is text that the server lacks', async () => {
    const tab = await openTab();
    const {hasUnsavedText} = await import('./documentStore');
    expect(hasUnsavedText(1)).toBe(false);
    stubStorage(full);
    server.down = true;
    tab.type('one two');
    expect(hasUnsavedText(1)).toBe(true);
    expect(hasUnsavedText(2)).toBe(false);

    stubStorage();
    tab.stop();
    await wait(0);
    vi.resetModules();
    const afterReload = await import('./documentStore');
    expect(afterReload.hasUnsavedText(1)).toBe(true);

    server.down = false;
    await wait(2000);
    expect(hasUnsavedText(1)).toBe(false);
  });

  it('saves on leaving and goes on trying without the page', async () => {
    const tab = await openTab();
    server.down = true;
    tab.type('one two');
    tab.stop();
    await wait(0);
    expect(held()?.content).toBe('one two');
    server.down = false;
    await wait(2000);
    expect(content()).toBe('one two');
    expect(held()).toBeNull();
  });

  it('finds the same text again while it is still being saved', async () => {
    const tab = await openTab();
    const before = server.documents.get(1)!;
    let answer = () => {};
    server.next(new Promise<void>(resolve => (answer = resolve)));
    tab.type('one two');
    tab.stop();
    const again = tab.reopen(before);
    expect(again).toBe(tab.store);
    tab.start(again);
    expect(tab.screen).toBe('one two');
    tab.type('one two three');
    answer();
    await wait(3000);
    expect(content()).toBe('one two three');
    expect(again.state).toMatchObject({needs: null, progress: 'Saved'});
  });

  it('tells the page that opened it last, not the one before', async () => {
    const tab = await openTab();
    server.user = null;
    tab.type('one two');
    await wait(2000);
    expect(tab.onSignedOut).toHaveBeenCalledOnce();
    tab.stop();

    const later = {onSaved: vi.fn(), onSignedOut: vi.fn(), onCreated: vi.fn()};
    const again = tab.reopen(server.documents.get(1)!, later);
    expect(again).toBe(tab.store);
    tab.start(again);
    await wait(0);
    expect(later.onSignedOut).toHaveBeenCalledOnce();
    server.user = {id: 1};
    await wait(30_000);
    expect(later.onSaved).toHaveBeenCalledOnce();
    expect(tab.onSignedOut).toHaveBeenCalledOnce();
  });

  it('restores unsaved text on a reload and saves it', async () => {
    hold('one two');
    const tab = await openTab();
    expect(tab.screen).toBe('one two');
    expect(content()).toBe('one two');
    expect(held()).toBeNull();
  });

  it('never restores the text of another user', async () => {
    hold('secret', {userId: 2});
    const tab = await openTab();
    expect(tab.screen).toBe('one');
    expect(held()?.content).toBe('secret');
  });

  it('asks when restored text is based on an older revision', async () => {
    hold('mine');
    server.change(1, {content: 'theirs'});
    const tab = await openTab();
    await wait(60_000);
    expect(tab.screen).toBe('mine');
    expect(tab.store.state.needs).toBe('choice');
    expect(puts()).toHaveLength(0);
    expect(content()).toBe('theirs');
    expect(held()?.content).toBe('mine');
  });

  it('asks again after another reload in the middle of a conflict', async () => {
    hold('mine');
    server.change(1, {content: 'theirs'});
    const tab = await openTab();
    tab.type('mine too');
    tab.fire('pagehide');

    const next = await openTab();
    await wait(60_000);
    expect(next.screen).toBe('mine too');
    expect(next.store.state.needs).toBe('choice');
    expect(content()).toBe('theirs');
  });

  it('does not ask when the newer revision has the same text', async () => {
    hold('mine');
    server.change(1, {content: 'mine'});
    const tab = await openTab();
    expect(tab.store.state).toMatchObject({needs: null, progress: 'Saved'});
    expect(held()).toBeNull();
  });
});

describe('a conflict', () => {
  async function conflict() {
    const tab = await openTab();
    server.change(1, {title: 'Song', content: 'theirs'});
    tab.type('mine');
    await wait(2000);
    expect(tab.store.state.needs).toBe('choice');
    expect(tab.screen).toBe('mine');
    return tab;
  }

  it('keeps the text and lets typing go on, saving nothing', async () => {
    const tab = await conflict();
    tab.type('mine, more');
    await wait(60_000);
    expect(puts()).toHaveLength(1);
    expect(held()).toMatchObject({content: 'mine, more', revision: 1});
  });

  it('keep mine: copies the other version first, then saves', async () => {
    const tab = await conflict();
    const done = tab.store.keepMine();
    expect(content()).toBe('theirs');
    await wait(0);
    await done;
    await wait(0);
    expect(server.requests.slice(-2).map(({method}) => method)).toEqual([
      'POST',
      'PUT',
    ]);
    expect(content()).toBe('mine');
    expect(server.documents.get(2)).toMatchObject({
      ...{title: 'Song (other copy)', content: 'theirs'},
    });
    expect(tab.store.state).toMatchObject({needs: null, progress: 'Saved'});
  });

  it('keep mine: asks again when the server has moved on', async () => {
    const tab = await conflict();
    let answer = () => {};
    server.next(new Promise<void>(resolve => (answer = resolve)));
    void tab.store.keepMine();
    server.change(1, {content: 'theirs again'});
    answer();
    await wait(0);
    await wait(0);
    expect(tab.store.state.needs).toBe('choice');
    expect(content()).toBe('theirs again');

    void tab.store.keepMine();
    await wait(0);
    await wait(0);
    expect(content()).toBe('mine');
    expect([content(2), content(3)]).toEqual(['theirs', 'theirs again']);
  });

  it('load the other: copies mine, with what is typed meanwhile', async () => {
    const tab = await conflict();
    let answer = () => {};
    server.next(new Promise<void>(resolve => (answer = resolve)));
    void tab.store.loadOther();
    tab.type('mine, more');
    expect(tab.store.state.needs).toBeNull();
    answer();
    await wait(0);
    expect(tab.screen).toBe('theirs');
    expect(server.documents.get(2)).toMatchObject({
      ...{title: 'Untitled (other copy)', content: 'mine, more'},
    });
    expect(held()).toBeNull();
    await wait(60_000);
    expect(content()).toBe('theirs');
  });

  it.each(['keepMine', 'loadOther'] as const)(
    '%s: a failed copy replaces nothing, and a retry makes only one',
    async choice => {
      const tab = await conflict();
      server.next('lost response');
      void tab.store[choice]();
      await wait(0);
      expect(tab.store.state).toMatchObject({
        needs: 'choice',
        message: 'The copy could not be saved, so nothing was replaced.',
      });
      expect([tab.screen, content()]).toEqual(['mine', 'theirs']);
      expect(held()?.content).toBe('mine');

      void tab.store[choice]();
      await wait(0);
      await wait(0);
      expect(server.documents.size).toBe(2);
      expect(tab.store.state.needs).toBeNull();
    },
  );

  it('keeps the copy’s title within the limit', async () => {
    const tab = await openTab();
    tab.store.update({
      title: '🎵'.repeat(200),
      content: 'mine',
      scratchpad: '',
    });
    server.change(1, {content: 'theirs'});
    await wait(2000);
    void tab.store.loadOther();
    await wait(0);
    const title = server.documents.get(2)!.title;
    expect(Array.from(title)).toHaveLength(200);
    expect(title.endsWith('🎵 (other copy)')).toBe(true);
  });

  it('loads a newer version at once when nothing is unsaved', async () => {
    const tab = await openTab();
    tab.store.receive(server.change(1, {content: 'theirs'}));
    expect(tab.screen).toBe('theirs');
    tab.type('theirs, and mine');
    await wait(2000);
    expect(content()).toBe('theirs, and mine');
  });

  it('ignores a refetch that is older than the last save', async () => {
    const tab = await openTab();
    const old = server.documents.get(1)!;
    tab.type('one two');
    await wait(2000);
    tab.store.receive(old);
    expect(tab.screen).toBe('one two');
  });
});

describe('two tabs', () => {
  it('follow each other, save once and never conflict', async () => {
    const a = await openTab();
    const b = await openTab();
    a.type('one two');
    await wait(300);
    b.hear();
    expect(b.screen).toBe('one two');
    await wait(1700);
    b.hear();
    expect(puts()).toHaveLength(1);
    expect(b.store.state.progress).toBe('Saved');

    b.type('one two three');
    await wait(2000);
    a.hear();
    expect(a.screen).toBe('one two three');
    expect(content()).toBe('one two three');
    expect(puts()).toHaveLength(2);
    expect(a.store.state).toMatchObject({needs: null, progress: 'Saved'});
  });

  it('take over from each other in the middle of a save', async () => {
    const a = await openTab();
    const b = await openTab();
    let answer = () => {};
    server.next(new Promise<void>(resolve => (answer = resolve)));
    a.type('one two');
    await wait(2000);
    b.hear();
    b.type('one two three');
    await wait(300);
    a.hear();
    answer();
    await wait(0);
    expect(held()?.content).toBe('one two three');
    b.hear();
    await wait(5000);
    expect(content()).toBe('one two three');
    expect(b.store.state).toMatchObject({needs: null, progress: 'Saved'});
  });

  it('save what a closed tab left behind', async () => {
    const a = await openTab();
    const b = await openTab();
    server.down = true;
    a.type('one two');
    await wait(300);
    b.hear();
    a.stop = () => {};
    server.down = false;
    b.fire('focus');
    await wait(0);
    expect(content()).toBe('one two');
  });

  it('never write over text they have not seen', async () => {
    const a = await openTab();
    const stale = await openTab();
    server.down = true;
    a.type('from a');
    await wait(300);
    stale.type('from the stale tab');
    await wait(300);
    expect(held()?.content).toBe('from a');
    const strays = Object.keys(real).filter(name => name.startsWith(`${key}:`));
    expect(strays.map(name => held(name)?.content)).toEqual([
      'from the stale tab',
    ]);
  });

  it('turn text a tab left on its own into a copy, once', async () => {
    const stray = `${key}:abc`;
    hold('lost and found');
    real.setItem(stray, real.getItem(key)!);
    real.removeItem(key);
    server.next('lost response');
    await openTab();
    expect(held(stray)?.content).toBe('lost and found');
    await openTab();
    expect(held(stray)).toBeNull();
    expect([server.documents.size, content(2)]).toEqual([2, 'lost and found']);
  });
});

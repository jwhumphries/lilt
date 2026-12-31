import {afterEach, beforeEach, expect, it, vi} from 'vitest';

const sent = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
const bodies = () => sent.mock.calls.map(([, init]) => init.body);
let visibility: DocumentVisibilityState;
let look: () => void;

async function openTab() {
  vi.resetModules();
  vi.spyOn(document, 'addEventListener').mockImplementation(
    (_type: string, listener: unknown) => {
      look = listener as () => void;
    },
  );
  const {countVisits} = await import('./visit');
  countVisits();
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  localStorage.clear();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  );
  sent.mockReset();
  sent.mockImplementation(() =>
    Promise.resolve(new Response(null, {status: 204})),
  );
  vi.stubGlobal('fetch', sent);
  vi.useFakeTimers();
  vi.setSystemTime('2026-12-31T23:00:00Z');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('counts each load, and the browser once a day', async () => {
  await openTab();
  look();
  await openTab();
  expect(bodies()).toEqual(['{"first":true}', '{"first":false}']);

  vi.setSystemTime('2027-01-01T01:00:00Z');
  look();
  look();
  expect(bodies().slice(2)).toEqual(['{"first":true}']);
});

it('waits until the tab is looked at', async () => {
  visibility = 'hidden';
  await openTab();
  expect(sent).not.toHaveBeenCalled();
  visibility = 'visible';
  look();
  expect(sent).toHaveBeenCalledOnce();
});

it('is first again when it could not be counted', async () => {
  sent.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await openTab();
  await openTab();
  expect(bodies()).toEqual(['{"first":true}', '{"first":true}']);
});

it('is never first where nothing can be stored', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('full', 'QuotaExceededError');
    },
  });
  await openTab();
  expect(bodies()).toEqual(['{"first":false}']);
});

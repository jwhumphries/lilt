import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {DictionaryMessage} from './protocol';

async function startWorker(response: Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(response)),
  );
  const sent: DictionaryMessage[] = [];
  vi.spyOn(self, 'postMessage').mockImplementation((message: unknown) => {
    sent.push(message as DictionaryMessage);
  });
  const listen = vi
    .spyOn(self, 'addEventListener')
    .mockImplementation(() => {});
  await import('./dictionary.worker');
  const receive = listen.mock.calls.find(([type]) => type === 'message')![1];
  (receive as EventListener)(
    new MessageEvent('message', {data: {id: 7, words: ['love', 'loved']}}),
  );
  await vi.waitFor(() => expect(sent).not.toHaveLength(0));
  return sent;
}

describe('dictionary worker', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('answers words asked for while it loads', async () => {
    const sent = await startWorker(new Response('love L AH1 V\n'));
    expect(sent).toEqual([
      {
        id: 7,
        entries: [
          ['love', {source: 'dict', phones: [['L', 'AH1', 'V']], syllables: 1}],
          [
            'loved',
            {source: 'derived', phones: [['L', 'AH1', 'V', 'D']], syllables: 1},
          ],
        ],
      },
    ]);
  });

  it('reports a dictionary that does not load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const sent = await startWorker(new Response('', {status: 500}));
    expect(sent).toEqual([{failed: true}]);
  });
});

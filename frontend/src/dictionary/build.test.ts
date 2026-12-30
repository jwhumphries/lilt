import {beforeEach, expect, it, vi} from 'vitest';
import {parseDictionary} from '../analysis';
import {buildDictionary} from './build';

const lines = Array.from({length: 1000}, (_, i) => `w${i} AH${i % 3}`);
const text = `live L AY1 V\nlive(2) L IH1 V # x\n${lines.join('\n')}`;

// Every look at the clock uses up a slice.
beforeEach(() => {
  let clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += 10));
});

it('builds what parseDictionary does, over several slices', async () => {
  const built = await buildDictionary(text, new AbortController().signal);
  expect(built).toEqual(parseDictionary(text));
});

it('lets other tasks run between slices, and stops when aborted', async () => {
  const abort = new AbortController();
  setTimeout(() => abort.abort());
  await expect(buildDictionary(text, abort.signal)).rejects.toThrow(
    expect.objectContaining({name: 'AbortError'}),
  );
});

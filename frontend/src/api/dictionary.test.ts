import {beforeEach, describe, expect, it, vi} from 'vitest';
import {gzippedDictionary} from '../analysis/testdata/lexicon';
import {fetchDictionary} from './dictionary';

describe('fetchDictionary', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('unzips the shipped asset', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(gzippedDictionary));
    await expect(fetchDictionary()).resolves.toContain('\nlove L AH1 V\n');
  });

  it('accepts text the browser has already unzipped', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('love L AH1 V\n'));
    await expect(fetchDictionary()).resolves.toBe('love L AH1 V\n');
  });

  it.each([
    ['an error status', () => new Response('love L AH1 V\n', {status: 404})],
    ['the index page', () => new Response('<!doctype html>\n<html></html>\n')],
    ['a cut-off file', () => new Response(gzippedDictionary.subarray(0, 999))],
  ])('rejects %s', async (_, response) => {
    vi.mocked(fetch).mockResolvedValue(response());
    await expect(fetchDictionary()).rejects.toThrow();
  });
});

import {beforeEach, describe, expect, it, vi} from 'vitest';
import {guess} from '../analysis';
import {createDictionary} from './client';

function setup(load: () => Promise<string>) {
  const calls: string[] = [];
  const dictionary = createDictionary(
    {onReady: () => calls.push('ready'), onError: () => calls.push('error')},
    load,
  );
  return {calls, ...dictionary};
}

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('createDictionary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('answers nothing until ready, then every word at once', async () => {
    const {calls, lexicon} = setup(() => Promise.resolve('love L AH1 V\n'));
    expect(calls).toEqual([]);
    expect(lexicon.get('love')).toBeUndefined();

    await vi.waitFor(() => expect(calls).toEqual(['ready']));
    const love = lexicon.get('love');
    expect(love).toEqual({
      source: 'dict',
      phones: [['L', 'AH1', 'V']],
      syllables: 1,
    });
    expect(lexicon.get('love')).toBe(love);
    expect(lexicon.get('loved')?.source).toBe('derived');
    expect(lexicon.get('12345')?.source).toBe('unknown');
  });

  it('guesses every word after a failed load', async () => {
    const {calls, lexicon} = setup(() => Promise.reject(new Error('offline')));
    expect(calls).toEqual([]);
    await vi.waitFor(() => expect(calls).toEqual(['error', 'ready']));
    for (const word of ['yellow', '24', '12345']) {
      expect(lexicon.get(word)).toEqual(guess(word));
    }
  });

  it.each([
    ['a load', () => Promise.resolve('love L AH1 V\n')],
    ['a failure', () => Promise.reject(new Error('offline'))],
  ])('stays silent when disposed during %s', async (_, load) => {
    const {calls, lexicon, dispose} = setup(load);
    dispose();
    await settle();
    expect(calls).toEqual([]);
    expect(lexicon.get('love')).toBeUndefined();
  });
});

import client from './client';

export interface WordPhonetics {
  syllable_count: number | null;
  stress_pattern: string | null;
  phonemes: string | null;
}

export const analyzeWords = (
  words: string[],
): Promise<{words: Record<string, WordPhonetics>}> =>
  client
    .get('/analyze/words', {params: {words: words.join(',')}})
    .then(r => r.data);

export const getRhymes = (word: string): Promise<{rhymes: string[]}> =>
  client.get('/analyze/rhymes', {params: {word}}).then(r => r.data);

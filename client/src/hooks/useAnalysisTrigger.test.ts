import {findUncachedWords} from './useAnalysisTrigger';

test('findUncachedWords returns only words not in cache', () => {
  const cached = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  };
  const words = ['cat', 'dog', 'cat'];
  expect(findUncachedWords(words, cached)).toEqual(['dog']);
});

test('findUncachedWords returns empty array when all cached', () => {
  const cached = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  };
  expect(findUncachedWords(['cat'], cached)).toEqual([]);
});

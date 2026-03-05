import {
  stripPunctuation,
  getRhymeKey,
  computeRhymeScheme,
  getFirstConsonantSound,
  findAlliterations,
} from './analysis';

test('stripPunctuation removes non-alpha chars and lowercases', () => {
  expect(stripPunctuation('Hello!')).toBe('hello');
  expect(stripPunctuation("don't")).toBe("don't");
  expect(stripPunctuation('...word...')).toBe('word');
});

test('getRhymeKey extracts from last stressed vowel', () => {
  expect(getRhymeKey('K AE1 T')).toBe('AE1 T');
  expect(getRhymeKey('M AE1 T')).toBe('AE1 T');
});

test('getRhymeKey returns full string when no stress', () => {
  expect(getRhymeKey('DH AH0')).toBe('DH AH0');
});

test('computeRhymeScheme groups rhyming endings', () => {
  const phonetics = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
    mat: {syllable_count: 1, stress_pattern: '1', phonemes: 'M AE1 T'},
    dog: {syllable_count: 1, stress_pattern: '1', phonemes: 'D AO1 G'},
  };
  const stanzas = [
    {
      id: 1,
      title: null,
      position: 1,
      document_id: 1,
      lines: [
        {id: 100, content: 'the cat', position: 1, stanza_id: 1},
        {id: 101, content: 'the mat', position: 2, stanza_id: 1},
        {id: 102, content: 'the dog', position: 3, stanza_id: 1},
      ],
    },
  ];
  const {scheme} = computeRhymeScheme(stanzas, phonetics);
  expect(scheme[100]).toBe(scheme[101]);
  expect(scheme[100]).toMatch(/[A-Z]/);
  expect(scheme[102]).toBe('-');
});

test('getFirstConsonantSound returns first consonant phoneme', () => {
  expect(getFirstConsonantSound('K AE1 T')).toBe('K');
  expect(getFirstConsonantSound('AE1 T')).toBeNull();
  expect(getFirstConsonantSound(null)).toBeNull();
});

test('findAlliterations marks words sharing first consonant sound', () => {
  const words = ['cats', 'come', 'to', 'play'];
  const phonetics = {
    cats: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T S'},
    come: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AH1 M'},
    to: {syllable_count: 1, stress_pattern: '0', phonemes: 'T UW1'},
    play: {syllable_count: 1, stress_pattern: '1', phonemes: 'P L EY1'},
  };
  const result = findAlliterations(words, phonetics);
  expect(result[0]).toBe(true); // cats
  expect(result[1]).toBe(true); // come
  expect(result[2]).toBe(false); // to (stop word)
  expect(result[3]).toBe(false); // play
});

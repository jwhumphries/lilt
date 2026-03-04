import {useAnalyzeStore} from './analyzeStore';

beforeEach(() => {
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: true,
      alliteration: true,
    },
    loading: false,
  });
});

test('mergePhonetics adds new words without losing existing', () => {
  useAnalyzeStore.getState().setPhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  });

  useAnalyzeStore.getState().mergePhonetics({
    dog: {syllable_count: 1, stress_pattern: '1', phonemes: 'D AO1 G'},
  });

  const {phonetics} = useAnalyzeStore.getState();
  expect(phonetics.cat).toBeDefined();
  expect(phonetics.dog).toBeDefined();
});

test('mergePhonetics overwrites existing entries for same word', () => {
  useAnalyzeStore.getState().setPhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  });

  useAnalyzeStore.getState().mergePhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T UPDATED'},
  });

  expect(useAnalyzeStore.getState().phonetics.cat.phonemes).toBe(
    'K AE1 T UPDATED',
  );
});

import {render, screen} from '@testing-library/react';
import AnnotationOverlay from './AnnotationOverlay';
import {useAnalyzeStore} from '../../store/analyzeStore';

beforeEach(() => {
  useAnalyzeStore.setState({
    phonetics: {
      cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
      sat: {syllable_count: 1, stress_pattern: '1', phonemes: 'S AE1 T'},
    },
    rhymeScheme: {100: 'A'},
    rhymeColors: {A: 'var(--color-rhyme-a)'},
    overlays: {
      syllablesPerWord: true,
      syllablesPerLine: true,
      wordsPerLine: true,
      rhymeScheme: true,
      alliteration: true,
    },
    loading: false,
  });
});

test('renders syllable counts when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  const ones = screen.getAllByText('1');
  expect(ones.length).toBeGreaterThanOrEqual(2);
});

test('renders rhyme badge when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(screen.getByText('A')).toBeInTheDocument();
});

test('renders word count when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(screen.getByText('2w')).toBeInTheDocument();
});

test('renders alliteration highlight when overlay is on', () => {
  useAnalyzeStore.setState({
    phonetics: {
      cats: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T S'},
      come: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AH1 M'},
    },
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: true,
    },
  });
  const {container} = render(
    <AnnotationOverlay
      lineId={100}
      content="cats come"
      wordPositions={[
        {word: 'cats', left: 0, top: 0, width: 30, height: 20},
        {word: 'come', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(container.querySelectorAll('.bg-highlight')).toHaveLength(2);
});

test('does not render annotations when all overlays are off', () => {
  useAnalyzeStore.setState({
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: false,
    },
  });
  const {container} = render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(container.querySelector('[data-annotation]')).toBeNull();
});

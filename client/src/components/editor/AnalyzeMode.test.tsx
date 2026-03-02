import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import AnalyzeMode from './AnalyzeMode';
import * as analyzeApi from '../../api/analyze';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import type {DocumentFull} from '../../api/documents';

vi.mock('../../api/analyze');

const mockDoc: DocumentFull = {
  id: 1,
  title: 'Test',
  description: null,
  rhyme_scheme: null,
  word_count: 0,
  line_count: 0,
  tags: [],
  updated_at: '',
  created_at: '',
  stanzas: [
    {
      id: 10,
      title: null,
      position: 1,
      document_id: 1,
      lines: [
        {id: 100, content: 'the cat sat', position: 1, stanza_id: 10},
        {id: 101, content: 'on the mat', position: 2, stanza_id: 10},
      ],
    },
  ],
};

const phoneticsResponse = {
  words: {
    the: {syllable_count: 1, stress_pattern: '0', phonemes: 'DH AH0'},
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
    sat: {syllable_count: 1, stress_pattern: '1', phonemes: 'S AE1 T'},
    on: {syllable_count: 1, stress_pattern: '0', phonemes: 'AO1 N'},
    mat: {syllable_count: 1, stress_pattern: '1', phonemes: 'M AE1 T'},
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState({
    document: mockDoc,
    mode: 'analyze',
    saveStatus: 'idle',
  });
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    loading: false,
    overlays: {
      syllablesPerWord: true,
      syllablesPerLine: true,
      wordsPerLine: true,
      rhymeScheme: true,
      alliteration: true,
    },
  });
});

test('renders lines and fetches phonetics on mount', async () => {
  vi.mocked(analyzeApi.analyzeWords).mockResolvedValue(phoneticsResponse);
  render(<AnalyzeMode />);
  expect(screen.getByText('cat')).toBeInTheDocument();
  expect(screen.getByText('mat')).toBeInTheDocument();
  await waitFor(() => expect(analyzeApi.analyzeWords).toHaveBeenCalledOnce());
});

test('shows syllable counts after phonetics load', async () => {
  vi.mocked(analyzeApi.analyzeWords).mockResolvedValue(phoneticsResponse);
  render(<AnalyzeMode />);
  // "cat" has 1 syllable — the count appears below it
  await waitFor(() => {
    const ones = screen.getAllByText('1');
    expect(ones.length).toBeGreaterThan(0);
  });
});

test('toggles an overlay off when clicked', async () => {
  vi.mocked(analyzeApi.analyzeWords).mockResolvedValue(phoneticsResponse);
  render(<AnalyzeMode />);
  const btn = screen.getByRole('button', {name: /syllables per word/i});
  await userEvent.click(btn);
  expect(useAnalyzeStore.getState().overlays.syllablesPerWord).toBe(false);
});

test('assigns rhyme scheme letters to rhyming line endings', async () => {
  vi.mocked(analyzeApi.analyzeWords).mockResolvedValue(phoneticsResponse);
  render(<AnalyzeMode />);
  // cat/sat/mat all end in AE1 T — should get the same letter
  await waitFor(() => {
    const {rhymeScheme} = useAnalyzeStore.getState();
    expect(rhymeScheme[100]).toBe(rhymeScheme[101]);
    expect(rhymeScheme[100]).toMatch(/[A-Z]/);
  });
});

import {
  describe,
  test,
  expect,
  beforeEach,
  beforeAll,
  afterAll,
  vi,
} from 'vitest';
import {render, screen} from '@testing-library/react';
import DocumentEditor from './DocumentEditor';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import type {DocumentFull} from '../../api/documents';

vi.mock('../../api/editor');
vi.mock('../../api/analyze', () => ({
  analyzeWords: vi.fn().mockResolvedValue({words: {}}),
}));

const originalGetBoundingClientRect = Range.prototype.getBoundingClientRect;
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 50,
    height: 20,
    top: 0,
    right: 50,
    bottom: 20,
    left: 0,
    toJSON: () => '',
  });
});
afterAll(() => {
  Range.prototype.getBoundingClientRect = originalGetBoundingClientRect;
});

const mockDoc: DocumentFull = {
  id: 1,
  title: 'Test',
  description: null,
  rhyme_scheme: null,
  word_count: 4,
  line_count: 2,
  tags: [],
  updated_at: '',
  created_at: '',
  stanzas: [
    {
      id: 1,
      title: null,
      position: 0,
      document_id: 1,
      lines: [
        {id: 10, content: 'hello world', position: 0, stanza_id: 1},
        {id: 11, content: 'foo bar', position: 1, stanza_id: 1},
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState({
    document: mockDoc,
    mode: 'write',
    saveStatus: 'idle',
  });
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: false,
    },
    loading: false,
  });
});

describe('DocumentEditor', () => {
  test('renders a single contentEditable with document text', () => {
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(editor.textContent).toBe('hello world\nfoo bar');
  });

  test('renders multi-stanza document with blank line separator', () => {
    useEditorStore.setState({
      document: {
        ...mockDoc,
        stanzas: [
          ...mockDoc.stanzas,
          {
            id: 2,
            title: null,
            position: 1,
            document_id: 1,
            lines: [
              {id: 20, content: 'second stanza', position: 0, stanza_id: 2},
            ],
          },
        ],
      },
    });
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor.textContent).toBe('hello world\nfoo bar\n\nsecond stanza');
  });

  test('uses white-space pre-wrap for natural line rendering', () => {
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor.style.whiteSpace).toBe('pre-wrap');
  });
});

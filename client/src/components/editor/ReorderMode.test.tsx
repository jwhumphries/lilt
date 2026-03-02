import {render, screen} from '@testing-library/react';
import {vi} from 'vitest';
import ReorderMode from './ReorderMode';
import {useEditorStore} from '../../store/editorStore';
import type {DocumentFull} from '../../api/documents';

vi.mock('../../api/editor');

const mockDoc: DocumentFull = {
  id: 1,
  title: 'My Poem',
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
      title: 'Verse 1',
      position: 1,
      document_id: 1,
      lines: [
        {id: 100, content: 'Hello world', position: 1, stanza_id: 10},
        {id: 101, content: 'Goodbye world', position: 2, stanza_id: 10},
      ],
    },
    {
      id: 20,
      title: null,
      position: 2,
      document_id: 1,
      lines: [{id: 200, content: 'Another line', position: 1, stanza_id: 20}],
    },
  ],
};

beforeEach(() => {
  useEditorStore.setState({
    document: mockDoc,
    mode: 'reorder',
    saveStatus: 'idle',
  });
});

test('renders all stanzas and lines', () => {
  render(<ReorderMode />);
  expect(screen.getByText('Hello world')).toBeInTheDocument();
  expect(screen.getByText('Goodbye world')).toBeInTheDocument();
  expect(screen.getByText('Another line')).toBeInTheDocument();
});

test('renders stanza title', () => {
  render(<ReorderMode />);
  expect(screen.getByText('Verse 1')).toBeInTheDocument();
});

test('shows fallback for untitled stanza', () => {
  render(<ReorderMode />);
  expect(screen.getByText(/stanza 2/i)).toBeInTheDocument();
});

test('shows drag handle for each stanza', () => {
  render(<ReorderMode />);
  expect(screen.getAllByLabelText('drag stanza')).toHaveLength(2);
});

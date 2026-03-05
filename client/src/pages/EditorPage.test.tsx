import {render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter, Routes, Route} from 'react-router-dom';
import {vi} from 'vitest';
import EditorPage from './EditorPage';
import * as docsApi from '../api/documents';
import {useAuthStore} from '../store/authStore';
import {useEditorStore} from '../store/editorStore';
import type {DocumentFull} from '../api/documents';

vi.mock('../api/documents');
vi.mock('../api/editor');
vi.mock('../api/analyze', () => ({
  analyzeWords: vi.fn().mockResolvedValue({words: {}}),
  getRhymes: vi.fn().mockResolvedValue({rhymes: []}),
}));
vi.mock('../components/ui/ThemeSwitcher', () => ({
  ThemeSwitcher: () => null,
}));

const mockDoc: DocumentFull = {
  id: 1,
  title: 'My Poem',
  description: null,
  rhyme_scheme: null,
  word_count: 0,
  line_count: 0,
  tags: [],
  updated_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
  stanzas: [
    {
      id: 10,
      title: null,
      position: 1,
      document_id: 1,
      lines: [{id: 100, content: 'Hello world', position: 1, stanza_id: 10}],
    },
  ],
};

const renderPage = () => {
  useAuthStore.setState({
    token: 'tok',
    user: {id: 1, email: 'a@b.com', username: 'ab', display_name: 'AB'},
  });
  useEditorStore.setState({document: null, mode: 'write', saveStatus: 'idle'});
  return render(
    <MemoryRouter initialEntries={['/documents/1']}>
      <Routes>
        <Route path="/documents/:id" element={<EditorPage />} />
        <Route path="/documents" element={<div>documents list</div>} />
      </Routes>
    </MemoryRouter>,
  );
};

test('shows loading state then renders document and lines', async () => {
  vi.mocked(docsApi.fetchDocument).mockResolvedValue({document: mockDoc});
  renderPage();
  expect(screen.getByRole('status')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('My Poem')).toBeInTheDocument());
  expect(screen.getByText('Hello world')).toBeInTheDocument();
});

test('navigates to /documents on fetch error', async () => {
  vi.mocked(docsApi.fetchDocument).mockRejectedValue(new Error('not found'));
  renderPage();
  await waitFor(() =>
    expect(screen.getByText('documents list')).toBeInTheDocument(),
  );
});

import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Routes, Route} from 'react-router-dom';
import {vi} from 'vitest';
import DocumentsPage from './DocumentsPage';
import * as docsApi from '../api/documents';
import {useAuthStore} from '../store/authStore';
import type {DocumentSummary} from '../api/documents';

vi.mock('../api/documents');

const mockDoc: DocumentSummary = {
  id: 1,
  title: 'My Poem',
  description: null,
  rhyme_scheme: null,
  word_count: 10,
  line_count: 3,
  tags: [],
  updated_at: '2026-01-01T00:00:00Z',
  created_at: '2026-01-01T00:00:00Z',
};

const renderPage = () => {
  useAuthStore.setState({
    token: 'tok',
    user: {id: 1, email: 'a@b.com', username: 'ab', display_name: 'AB'},
  });
  return render(
    <MemoryRouter initialEntries={['/documents']}>
      <Routes>
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="/documents/:id" element={<div>editor</div>} />
        <Route path="/login" element={<div>login</div>} />
      </Routes>
    </MemoryRouter>,
  );
};

test('renders document list after loading', async () => {
  vi.mocked(docsApi.listDocuments).mockResolvedValue({documents: [mockDoc]});
  renderPage();
  await waitFor(() => expect(screen.getByText('My Poem')).toBeInTheDocument());
  expect(screen.getByText(/3 lines/)).toBeInTheDocument();
});

test('shows empty state when no documents', async () => {
  vi.mocked(docsApi.listDocuments).mockResolvedValue({documents: []});
  renderPage();
  await waitFor(() =>
    expect(screen.getByText(/no documents yet/i)).toBeInTheDocument(),
  );
});

test('navigates to editor on create', async () => {
  vi.mocked(docsApi.listDocuments).mockResolvedValue({documents: []});
  vi.mocked(docsApi.createDocument).mockResolvedValue({document: mockDoc});
  renderPage();
  await waitFor(() => screen.getByRole('button', {name: /new document/i}));
  await userEvent.click(screen.getByRole('button', {name: /new document/i}));
  await waitFor(() => expect(screen.getByText('editor')).toBeInTheDocument());
});

test('removes document from list on delete confirmation', async () => {
  vi.mocked(docsApi.listDocuments).mockResolvedValue({documents: [mockDoc]});
  vi.mocked(docsApi.deleteDocument).mockResolvedValue(undefined);
  renderPage();
  await waitFor(() => screen.getByText('My Poem'));
  await userEvent.click(screen.getByRole('button', {name: /delete document/i}));
  await waitFor(() => screen.getByText(/are you sure/i));
  await userEvent.click(screen.getByRole('button', {name: /^delete$/i}));
  await waitFor(() =>
    expect(screen.queryByText('My Poem')).not.toBeInTheDocument(),
  );
});

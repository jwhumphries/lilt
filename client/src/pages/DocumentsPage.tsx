import {useEffect, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {listDocuments, createDocument, deleteDocument} from '../api/documents';
import type {DocumentSummary} from '../api/documents';
import {logout} from '../api/auth';
import {useAuthStore} from '../store/authStore';

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clearAuth = useAuthStore(s => s.clearAuth);
  const user = useAuthStore(s => s.user);
  const navigate = useNavigate();

  useEffect(() => {
    void listDocuments()
      .then(r => setDocuments(r.documents))
      .catch(() => setError('Failed to load documents. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const {document} = await createDocument('Untitled');
      void navigate(`/documents/${document.id}`);
    } catch {
      setError('Failed to create document. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      await deleteDocument(id);
      setDocuments(prev => prev.filter(d => d.id !== id));
    } catch {
      setError('Failed to delete document. Please try again.');
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      clearAuth();
      void navigate('/login');
    }
  };

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-4">
        <h1 className="font-display text-xl font-bold italic tracking-tight text-primary">
          Lilt
        </h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-text-muted">
            {user?.display_name ?? user?.username}
          </span>
          <button
            onClick={handleLogout}
            className="text-sm text-text-muted hover:text-text"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-8">
        {error && <p className="mb-4 text-sm text-danger">{error}</p>}

        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-medium">Your documents</h2>
          <button
            onClick={handleCreate}
            disabled={creating}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50"
          >
            {creating ? 'Creating\u2026' : 'New document'}
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-text-muted">Loading&hellip;</p>
        ) : documents.length === 0 ? (
          <div className="py-16 text-center text-text-muted">
            <p className="text-sm">No documents yet.</p>
            <button
              onClick={handleCreate}
              className="mt-2 text-sm text-primary hover:underline"
            >
              Create your first document
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {documents.map(doc => (
              <DocumentCard
                key={doc.id}
                document={doc}
                onOpen={() => navigate(`/documents/${doc.id}`)}
                onDelete={() => handleDelete(doc.id)}
              />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

interface DocumentCardProps {
  document: DocumentSummary;
  onOpen: () => void;
  onDelete: () => void;
}

function DocumentCard({document: doc, onOpen, onDelete}: DocumentCardProps) {
  const [confirming, setConfirming] = useState(false);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirming) {
      onDelete();
    } else {
      setConfirming(true);
    }
  };

  return (
    <li
      onClick={onOpen}
      className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-surface px-5 py-4 transition-colors hover:border-primary/40 hover:bg-primary-light"
    >
      <div>
        <p className="font-display text-sm font-medium">{doc.title}</p>
        <p className="mt-0.5 text-xs text-text-muted">
          {doc.line_count} {doc.line_count === 1 ? 'line' : 'lines'} ·{' '}
          {doc.word_count} {doc.word_count === 1 ? 'word' : 'words'} · updated{' '}
          {new Date(doc.updated_at).toLocaleDateString()}
        </p>
      </div>
      <button
        onClick={handleDelete}
        onMouseLeave={() => setConfirming(false)}
        onBlur={() => setConfirming(false)}
        className={`rounded px-2 py-1 text-xs ${
          confirming
            ? 'bg-danger-light font-medium text-danger'
            : 'text-text-muted hover:text-danger'
        }`}
      >
        {confirming ? 'Confirm delete' : 'Delete'}
      </button>
    </li>
  );
}

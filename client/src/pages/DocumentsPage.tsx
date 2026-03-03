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
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] px-6 py-4 flex items-center justify-between">
        <h1 className="font-display text-xl font-bold italic tracking-tight text-[var(--color-primary)]">
          Lilt
        </h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-[var(--color-text-muted)]">
            {user?.display_name ?? user?.username}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {error && (
          <p className="text-[var(--color-danger)] text-sm mb-4">{error}</p>
        )}

        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-medium">Your documents</h2>
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className="bg-[var(--color-primary)] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[var(--color-primary-hover)] disabled:opacity-50"
          >
            {creating ? 'Creating\u2026' : 'New document'}
          </button>
        </div>

        {loading ? (
          <p className="text-[var(--color-text-muted)] text-sm">
            Loading\u2026
          </p>
        ) : documents.length === 0 ? (
          <div className="text-center py-16 text-[var(--color-text-muted)]">
            <p className="text-sm">No documents yet.</p>
            <button
              onClick={handleCreate}
              className="mt-2 text-[var(--color-primary)] text-sm hover:underline"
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
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-5 py-4 flex items-center justify-between cursor-pointer hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary-light)] transition-colors"
    >
      <div>
        <p className="font-display font-medium text-sm">{doc.title}</p>
        <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
          {doc.line_count} {doc.line_count === 1 ? 'line' : 'lines'} ·{' '}
          {doc.word_count} {doc.word_count === 1 ? 'word' : 'words'} · updated{' '}
          {new Date(doc.updated_at).toLocaleDateString()}
        </p>
      </div>
      <button
        onClick={handleDelete}
        onMouseLeave={() => setConfirming(false)}
        onBlur={() => setConfirming(false)}
        className={`text-xs px-2 py-1 rounded ${
          confirming
            ? 'bg-[var(--color-danger-light)] text-[var(--color-danger)] font-medium'
            : 'text-[var(--color-text-muted)] hover:text-[var(--color-danger)]'
        }`}
      >
        {confirming ? 'Confirm delete' : 'Delete'}
      </button>
    </li>
  );
}

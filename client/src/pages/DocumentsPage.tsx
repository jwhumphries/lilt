import {useEffect, useRef, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {listDocuments, createDocument, deleteDocument} from '../api/documents';
import type {DocumentSummary} from '../api/documents';
import {logout} from '../api/auth';
import {useAuthStore} from '../store/authStore';
import {Button, Card, Badge, Skeleton, ThemeSwitcher} from '../components/ui';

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
        <Link
          to="/documents"
          className="font-display text-xl font-bold italic tracking-tight text-primary transition-colors hover:text-primary-hover"
        >
          Lilt
        </Link>
        <div className="flex items-center gap-3">
          <ThemeSwitcher />
          <span className="text-sm text-text-muted">
            {user?.display_name ?? user?.username}
          </span>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        {error && <p className="mb-4 text-sm text-danger">{error}</p>}

        <div className="mb-6 flex items-center justify-between">
          <h2 className="font-display text-lg font-medium">Your documents</h2>
          <Button loading={creating} onClick={() => void handleCreate()}>
            New document
          </Button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} variant="card" height="96px" />
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="py-16 text-center text-text-muted">
            <p className="text-sm">No documents yet.</p>
            <button
              type="button"
              onClick={() => void handleCreate()}
              className="mt-2 text-sm text-primary hover:underline"
            >
              Create your first document
            </button>
          </div>
        ) : (
          <ul className="space-y-3">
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
  const [showModal, setShowModal] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const trashRef = useRef<HTMLButtonElement>(null);
  const headingId = `delete-dialog-${doc.id}`;

  const handleTrashClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    trashRef.current?.focus();
  };

  const handleConfirmDelete = () => {
    setShowModal(false);
    onDelete();
  };

  useEffect(() => {
    if (showModal) dialogRef.current?.focus();
  }, [showModal]);

  useEffect(() => {
    if (!showModal) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showModal]);

  return (
    <li>
      <Card hoverable padding="md" onClick={onOpen}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-display text-base font-medium">{doc.title}</p>
            {doc.description && (
              <p className="mt-0.5 truncate text-sm text-text-muted">
                {doc.description}
              </p>
            )}
            {doc.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {doc.tags.map(tag => (
                  <Badge key={tag.id} color={tag.color ?? undefined}>
                    {tag.name}
                  </Badge>
                ))}
              </div>
            )}
            <p className="mt-2 text-xs text-text-muted">
              {doc.line_count} {doc.line_count === 1 ? 'line' : 'lines'} ·{' '}
              {doc.word_count} {doc.word_count === 1 ? 'word' : 'words'} ·
              updated {new Date(doc.updated_at).toLocaleDateString()}
            </p>
          </div>
          <button
            ref={trashRef}
            type="button"
            onClick={handleTrashClick}
            className="shrink-0 rounded p-1.5 text-text-muted transition-colors hover:text-danger"
            aria-label="Delete document"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
            </svg>
          </button>
        </div>
      </Card>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={closeModal}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            tabIndex={-1}
            className="mx-4 w-full max-w-sm rounded-lg border border-border bg-surface p-6 shadow-lg focus:outline-none"
            onClick={e => e.stopPropagation()}
          >
            <h3
              id={headingId}
              className="font-display text-base font-semibold text-text"
            >
              Delete document
            </h3>
            <p className="mt-2 text-sm text-text-muted">
              Are you sure you want to delete &ldquo;{doc.title}&rdquo;? This
              action cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={closeModal}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleConfirmDelete}>
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

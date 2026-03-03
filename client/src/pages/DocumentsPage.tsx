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
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Lilt</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">
            {user?.display_name ?? user?.username}
          </span>
          <button
            onClick={handleLogout}
            className="text-sm text-gray-500 hover:text-gray-700"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {error && <p className="text-red-500 text-sm mb-4">{error}</p>}

        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-medium">Your documents</h2>
          <button
            onClick={handleCreate}
            disabled={creating}
            className="bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {creating ? 'Creating…' : 'New document'}
          </button>
        </div>

        {loading ? (
          <p className="text-gray-400 text-sm">Loading…</p>
        ) : documents.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-sm">No documents yet.</p>
            <button
              onClick={handleCreate}
              className="mt-2 text-indigo-600 text-sm hover:underline"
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
      className="bg-white border rounded-lg px-5 py-4 flex items-center justify-between cursor-pointer hover:border-indigo-300 transition-colors"
    >
      <div>
        <p className="font-medium text-sm">{doc.title}</p>
        <p className="text-xs text-gray-400 mt-0.5">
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
            ? 'bg-red-100 text-red-600 font-medium'
            : 'text-gray-400 hover:text-red-500'
        }`}
      >
        {confirming ? 'Confirm delete' : 'Delete'}
      </button>
    </li>
  );
}

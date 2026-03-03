import {useEffect} from 'react';
import {useParams, useNavigate} from 'react-router-dom';
import {fetchDocument} from '../api/documents';
import {useEditorStore} from '../store/editorStore';
import ModeBar from '../components/editor/ModeBar';
import WriteMode from '../components/editor/WriteMode';
import ReorderMode from '../components/editor/ReorderMode';
import AnalyzeMode from '../components/editor/AnalyzeMode';

export default function EditorPage() {
  const {id} = useParams<{id: string}>();
  const navigate = useNavigate();
  const {document, mode, setDocument} = useEditorStore();

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setDocument(null);
    fetchDocument(Number(id))
      .then(r => {
        if (!cancelled) setDocument(r.document);
      })
      .catch(() => {
        if (!cancelled) void navigate('/documents');
      });
    return () => {
      cancelled = true;
    };
  }, [id, setDocument, navigate]);

  if (!document) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--color-text-muted)] text-sm">
          Loading&hellip;
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <ModeBar />
      <main className="max-w-3xl mx-auto px-6 py-8">
        {mode === 'write' && <WriteMode />}
        {mode === 'reorder' && <ReorderMode />}
        {mode === 'analyze' && <AnalyzeMode />}
      </main>
    </div>
  );
}

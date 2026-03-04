import {useEffect} from 'react';
import {useParams, useNavigate} from 'react-router-dom';
import {fetchDocument} from '../api/documents';
import {useEditorStore} from '../store/editorStore';
import {Skeleton} from '../components/ui';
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
      <div role="status" aria-label="Loading" className="min-h-screen">
        <div className="flex items-center justify-between border-b border-border bg-surface px-6 py-3">
          <Skeleton variant="text" width="120px" />
          <Skeleton variant="text" width="200px" />
          <Skeleton variant="text" width="80px" />
        </div>
        <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
          <Skeleton variant="text" width="60%" />
          <Skeleton variant="text" width="80%" />
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="text" width="70%" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <ModeBar />
      <main className="mx-auto max-w-3xl px-6 py-8">
        {mode === 'write' && <WriteMode />}
        {mode === 'reorder' && <ReorderMode />}
        {mode === 'analyze' && <AnalyzeMode />}
      </main>
    </div>
  );
}

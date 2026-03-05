import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import DocumentEditor from './DocumentEditor';
import OverlayPanel from './OverlayPanel';
import {createStanza, createLine} from '../../api/editor';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  const {analyzeAllWords} = useAnalysisTrigger();

  useEffect(() => {
    void analyzeAllWords();
  }, [document?.id, analyzeAllWords]);

  if (!document) return null;

  const handleNewStanza = async () => {
    try {
      const {stanza} = await createStanza(document.id);
      const {line} = await createLine(document.id, stanza.id);
      addStanza({...stanza, lines: [line]});
    } catch {
      // API failure — next document load will reconcile state.
    }
  };

  if (document.stanzas.length === 0) {
    return (
      <button
        type="button"
        onClick={() => void handleNewStanza()}
        aria-label="Start writing — create first stanza"
        className="cursor-text min-h-64 flex items-start pt-2 w-full text-left bg-transparent border-none p-0"
      >
        <span className="select-none font-body text-lg text-text-muted/40">
          Start writing…
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-6">
      <OverlayPanel />
      <DocumentEditor />
    </div>
  );
}

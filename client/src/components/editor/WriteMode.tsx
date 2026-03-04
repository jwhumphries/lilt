import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import StanzaBlock from './StanzaBlock';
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
      setTimeout(() => {
        window.document
          .querySelector<HTMLDivElement>(`[data-line-id="${line.id}"]`)
          ?.focus();
      }, 0);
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
    <div className="space-y-10">
      <OverlayPanel />
      {document.stanzas.map(stanza => (
        <StanzaBlock
          key={stanza.id}
          stanza={stanza}
          documentId={document.id}
          onNewStanza={handleNewStanza}
        />
      ))}
      <button
        onClick={() => void handleNewStanza()}
        className="text-sm text-text-muted opacity-50 transition-colors hover:text-primary hover:opacity-100"
      >
        + Add stanza
      </button>
    </div>
  );
}

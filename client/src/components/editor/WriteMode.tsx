import {useEditorStore} from '../../store/editorStore';
import StanzaBlock from './StanzaBlock';
import {createStanza, createLine} from '../../api/editor';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  if (!document) return null;

  const handleNewStanza = async () => {
    try {
      const {stanza} = await createStanza(document.id);
      const {line} = await createLine(document.id, stanza.id);
      addStanza({...stanza, lines: [line]});
      setTimeout(() => {
        window.document
          .querySelector<HTMLTextAreaElement>(`[data-line-id="${line.id}"]`)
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
        <span className="text-[var(--color-text-muted)] text-base select-none">
          Start writing…
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-8">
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
        className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors"
      >
        + Add stanza
      </button>
    </div>
  );
}

import {useRef, useState} from 'react';
import type {DocumentFull} from '../../api/documents';
import EditableLine from './EditableLine';
import {createLine, deleteLine, deleteStanza} from '../../api/editor';
import {useEditorStore} from '../../store/editorStore';

type Stanza = DocumentFull['stanzas'][0];

interface Props {
  stanza: Stanza;
  documentId: number;
  onNewStanza: () => Promise<void>;
}

export default function StanzaBlock({stanza, documentId, onNewStanza}: Props) {
  const {addLine, removeLine, removeStanza} = useEditorStore();
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const focusLine = (lineId: number) => {
    lineRefs.current.get(lineId)?.focus();
  };

  const handleEnter = async (afterLineId: number) => {
    const {line} = await createLine(documentId, stanza.id);
    addLine(stanza.id, line, afterLineId);
    setTimeout(() => focusLine(line.id), 0);
  };

  const handleDeleteLine = (lineId: number) => {
    const idx = stanza.lines.findIndex(l => l.id === lineId);
    const prev = stanza.lines[idx - 1];
    if (prev) setTimeout(() => focusLine(prev.id), 0);
  };

  const handleEnterEmpty = async (lineId: number) => {
    try {
      if (stanza.lines.length === 1) {
        // Last line in stanza — remove the whole stanza, then start a new one.
        await deleteStanza(documentId, stanza.id);
        removeStanza(stanza.id);
      } else {
        await deleteLine(documentId, stanza.id, lineId);
        removeLine(stanza.id, lineId);
      }
      await onNewStanza();
    } catch {
      setDeleteError('Failed to delete');
      setTimeout(() => setDeleteError(null), 3000);
    }
  };

  const handleDeleteStanza = async () => {
    try {
      await deleteStanza(documentId, stanza.id);
      removeStanza(stanza.id);
    } catch {
      setDeleteError('Failed to delete stanza');
      setTimeout(() => setDeleteError(null), 3000);
    }
  };

  return (
    <div className="group relative">
      {stanza.title && (
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-text-muted">
          {stanza.title}
        </p>
      )}
      <div className="space-y-0.5">
        {stanza.lines.map(line => (
          <EditableLine
            key={line.id}
            line={line}
            stanzaId={stanza.id}
            documentId={documentId}
            ref={el => {
              if (el) lineRefs.current.set(line.id, el);
              else lineRefs.current.delete(line.id);
            }}
            onEnter={() => handleEnter(line.id)}
            onEnterEmpty={() => void handleEnterEmpty(line.id)}
            onDeleteLine={() => handleDeleteLine(line.id)}
          />
        ))}
      </div>
      <button
        type="button"
        onClick={handleDeleteStanza}
        aria-label="Remove stanza"
        className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 focus:opacity-100 focus:outline-none focus:ring-1 focus:ring-danger text-xs text-text-muted/50 hover:text-danger transition-opacity"
      >
        Remove stanza
      </button>
      {deleteError && (
        <p
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
          className="mt-1 text-xs text-danger"
        >
          {deleteError}
        </p>
      )}
    </div>
  );
}

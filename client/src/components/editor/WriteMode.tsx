import {useEditorStore} from '../../store/editorStore';
import StanzaBlock from './StanzaBlock';
import {createStanza, createLine} from '../../api/editor';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  if (!document) return null;

  const handleNewStanza = async () => {
    const {stanza} = await createStanza(document.id);
    const {line} = await createLine(document.id, stanza.id);
    addStanza({...stanza, lines: [line]});
    setTimeout(() => {
      const textareas = window.document.querySelectorAll<HTMLTextAreaElement>('textarea');
      textareas[textareas.length - 1]?.focus();
    }, 0);
  };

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
        onClick={handleAddStanza}
        className="text-sm text-gray-400 hover:text-indigo-600 transition-colors"
      >
        + Add stanza
      </button>
    </div>
  );
}

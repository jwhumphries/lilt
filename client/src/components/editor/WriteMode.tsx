import {useEditorStore} from '../../store/editorStore';
import StanzaBlock from './StanzaBlock';
import {createStanza, createLine} from '../../api/editor';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  if (!document) return null;

  const handleAddStanza = async () => {
    const {stanza} = await createStanza(document.id);
    const {line} = await createLine(document.id, stanza.id);
    addStanza({...stanza, lines: [line]});
  };

  return (
    <div className="space-y-8">
      {document.stanzas.map(stanza => (
        <StanzaBlock key={stanza.id} stanza={stanza} documentId={document.id} />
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

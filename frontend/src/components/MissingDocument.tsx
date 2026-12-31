import {useState} from 'react';
import {useDocumentCache} from '../api/document';
import {usePageNavigate} from '../hooks/usePageNavigate';
import {createCopy} from '../storage/documentStore';
import {dropHeld, heldKey, readHeld} from '../storage/heldText';
import {sameText} from '../storage/text';
import {MessagePage} from './MessagePage';
import {PageLink} from './PageLink';

interface MissingDocumentProps {
  /** Null when the address holds no id. */
  id: number | null;
  userId: number;
}

export function MissingDocument({id, userId}: MissingDocumentProps) {
  const navigate = usePageNavigate();
  const cache = useDocumentCache();
  const key = id === null ? null : heldKey(id);
  const [held] = useState(() => key && readHeld(key, userId));
  const [failed, setFailed] = useState(false);

  async function save() {
    if (!held || !key) return;
    try {
      const document = await createCopy(held, held.title);
      const now = readHeld(key, userId);
      if (now && sameText(now, held)) dropHeld(key);
      cache.created(document);
      navigate(`/documents/${document.id}`);
    } catch {
      setFailed(true);
    }
  }

  return (
    <MessagePage title="Document not found">
      <p className="mb-8 font-body text-lg">
        This document does not exist. It may have been deleted.
        {held && ' This browser still has text from it that was never saved.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {held && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void save()}
          >
            Save that text as a new document
          </button>
        )}
        <PageLink
          to="/documents"
          className={held ? 'btn btn-ghost' : 'btn btn-primary'}
        >
          Go to your documents
        </PageLink>
      </div>
      {failed && (
        <p role="alert" className="mt-4">
          That did not work. The text is still in this browser. Try again.
        </p>
      )}
    </MessagePage>
  );
}

import {useEffect, useLayoutEffect, useState} from 'react';
import {Navigate, useLocation, useParams} from 'react-router';
import {isStatus, useDocument, useDocumentCache} from '../api/document';
import {useMe} from '../api/me';
import type {Document} from '../api/types';
import {AppContext} from '../commands/app';
import {rememberDocument} from '../components/documents/lastDocument';
import {MessagePage} from '../components/MessagePage';
import {MissingDocument} from '../components/MissingDocument';
import type {Place} from '../editor/controller';
import {useAppNavigation} from '../hooks/useAppNavigation';
import {openDocumentStore} from '../storage/documentStore';
import {rememberOpened} from '../storage/lastOpened';
import {EditorPage} from './EditorPage';

export function DocumentPage() {
  const id = Number(useParams().id);
  const me = useMe();
  const [userId, setUserId] = useState<number | null>(null);
  // Someone signed out while writing keeps the page and its text. Someone
  // else signing in does not get it.
  if (me.data && me.data.id !== userId) setUserId(me.data.id);

  if (userId !== null) {
    return Number.isSafeInteger(id) ? (
      <OpenDocument key={`${userId}:${id}`} id={id} userId={userId} />
    ) : (
      <MissingDocument id={null} userId={userId} />
    );
  }
  if (me.data === null) return <Navigate to="/login" replace />;
  if (me.isError || me.fetchStatus === 'paused') {
    return <Unreachable onRetry={() => void me.refetch()} />;
  }
  return <div className="page" />;
}

interface OpenDocumentProps {
  id: number;
  userId: number;
}

function OpenDocument({id, userId}: OpenDocumentProps) {
  const {data, error, refetch} = useDocument(id);
  if (data) return <DocumentEditor document={data} userId={userId} />;
  if (isStatus(error, 401)) return <Navigate to="/login" replace />;
  if (isStatus(error, 404)) return <MissingDocument id={id} userId={userId} />;
  if (error) return <Unreachable onRetry={() => void refetch()} />;
  return <div className="page" />;
}

interface DocumentEditorProps {
  document: Document;
  userId: number;
}

function DocumentEditor({document, userId}: DocumentEditorProps) {
  const {id} = document;
  const location = useLocation();
  const cache = useDocumentCache();
  const [store] = useState(() =>
    openDocumentStore({
      userId,
      document,
      onSaved: cache.saved,
      onCreated: cache.created,
      onSignedOut: cache.signedOut,
    }),
  );
  const [app] = useState(() => new AppContext(store));
  const [place] = useState(() => placeIn(location.state));
  useAppNavigation(app, true);

  useLayoutEffect(() => {
    if (place) app.editor.goTo(place);
  }, [app, place]);
  useEffect(() => {
    rememberOpened({userId, id});
    rememberDocument(id);
  }, [userId, id]);
  useEffect(() => store.receive(document), [store, document]);

  return <EditorPage app={app} />;
}

function Unreachable({onRetry}: {onRetry: () => void}) {
  return (
    <MessagePage title="This document cannot be reached">
      <p className="mb-8 font-body text-lg">
        Lilt did not answer. Anything not saved yet is kept in this browser.
      </p>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        Try again
      </button>
    </MessagePage>
  );
}

function placeIn(state: unknown): Place | null {
  return (state as {place?: Place} | null)?.place ?? null;
}

import {queryOptions, useQuery, useQueryClient} from '@tanstack/react-query';
import {sessionOf} from './cacheOwner';
import {api, ApiError} from './client';
import {documentsQuery, refreshDocuments} from './documentList';
import {meQuery} from './me';
import {asUser} from './session';
import type {Document} from './types';

export interface DocumentText {
  title: string;
  content: string;
  scratchpad: string;
}

export interface SavedText extends DocumentText {
  revision: number;
  updatedAt: string;
}

type NewDocument = Partial<DocumentText> & {clientKey: string};

const documentKey = (id: number) => ['document', id];

export function useDocument(id: number) {
  return useQuery(
    queryOptions({
      queryKey: documentKey(id),
      queryFn: ({client}) => asUser(client, fetchDocument(id)),
      // Offline, fail and say so instead of waiting.
      networkMode: 'always',
      staleTime: 0,
      // An old copy must not be what someone starts typing in.
      gcTime: 0,
    }),
  );
}

/** What the page does with the cache as a document is saved. */
export function useDocumentCache() {
  const client = useQueryClient();
  const session = sessionOf(client);
  // Saves go on after the page, and can end when someone else is signed in.
  const isOver = () => sessionOf(client) !== session;
  return {
    saved: (id: number, saved: SavedText) => {
      if (isOver()) return;
      client.setQueryData<Document>(
        documentKey(id),
        document => document && {...document, ...saved},
      );
      if (client.getQueryData(meQuery.queryKey) === null) {
        // Signed in again, in another tab.
        void client.invalidateQueries({queryKey: meQuery.queryKey});
      }
      refreshDocuments(client);
    },
    created: (document: Document) => {
      if (isOver()) return;
      client.setQueryData(documentKey(document.id), document);
      refreshDocuments(client);
    },
    /** Newest first. */
    list: () => client.query({...documentsQuery, staleTime: 0}),
    signedOut: () => {
      if (!isOver()) client.setQueryData(meQuery.queryKey, null);
    },
  };
}

/** The same `clientKey` never makes a second document. */
export async function createDocument(body: NewDocument): Promise<Document> {
  return checkDocument(await api.post<unknown>('/api/documents', body));
}

export async function saveDocument(
  id: number,
  {title, content, scratchpad}: DocumentText,
  revision: number,
  signal?: AbortSignal,
): Promise<SavedText> {
  const text = {title, content, scratchpad};
  const saved = await api.put<{revision?: unknown; updatedAt: string} | null>(
    `/api/documents/${id}/content`,
    {...text, revision},
    signal,
  );
  if (typeof saved?.revision !== 'number') {
    throw new Error('document: not a saved revision');
  }
  return {...text, revision: saved.revision, updatedAt: saved.updatedAt};
}

/** The server's document, when a save was made from an older revision. */
export function conflictIn(error: unknown): Document | null {
  return isStatus(error, 409) && isDocument(error.body) ? error.body : null;
}

export function isStatus(error: unknown, status: number): error is ApiError {
  return error instanceof ApiError && error.status === status;
}

/** Whether asking again could work: the server is down, busy or out of reach. */
export function isPassing(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.status >= 500 || error.status === 408 || error.status === 429;
}

/** What Lilt says when it takes nothing for now, as when a limit is reached. */
export function waitReason(error: unknown): string | null {
  const waits = isStatus(error, 429) || isStatus(error, 503);
  // Without a body it is a proxy that answers.
  return waits && error.body !== null ? error.message : null;
}

async function fetchDocument(id: number): Promise<Document> {
  return checkDocument(await api.get<unknown>(`/api/documents/${id}`));
}

// A proxy or a sign-in page for the network can answer 200 with anything.
function checkDocument(value: unknown): Document {
  if (!isDocument(value)) throw new Error('document: not a document');
  return value;
}

function isDocument(value: unknown): value is Document {
  if (typeof value !== 'object' || value === null) return false;
  const document = value as Record<string, unknown>;
  return (
    typeof document.id === 'number' &&
    typeof document.revision === 'number' &&
    typeof document.title === 'string' &&
    typeof document.content === 'string' &&
    typeof document.scratchpad === 'string'
  );
}

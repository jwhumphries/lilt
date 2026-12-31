import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {QueryClient} from '@tanstack/react-query';
import {api} from './client';
import {asUser, ignoreMissing} from './session';
import type {Document, DocumentSummary, Tag} from './types';

export const documentsQuery = queryOptions({
  queryKey: ['documents'],
  queryFn: ({client}) =>
    asUser(client, api.get<DocumentSummary[]>('/api/documents')),
  // Offline, fail and say so instead of waiting.
  networkMode: 'always',
  refetchOnReconnect: true,
  refetchOnMount: 'always',
});

export function useDocuments() {
  return useQuery(documentsQuery);
}

/** The same `clientKey` never makes a second document. */
export function useCreateDocument() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (clientKey: string) =>
      asUser(client, api.post<Document>('/api/documents', {clientKey})),
    onSuccess: document => addDocument(client, document),
  });
}

export function useDuplicateDocument() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (id: number) =>
      asUser(client, api.post<Document>(`/api/documents/${id}/duplicate`)),
    onSuccess: document => addDocument(client, document),
    onError: () => refreshDocuments(client),
  });
}

export function useDeleteDocument() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({id}: DocumentSummary) =>
      asUser(client, ignoreMissing(api.delete(`/api/documents/${id}`))),
    onMutate: ({id}) =>
      changeList(client, list => list.filter(document => document.id !== id)),
    onSuccess: (_, {id}) => {
      client.removeQueries({queryKey: ['document', id]});
    },
    onError: (_, document) =>
      changeList(client, list => putFirst(list, document).sort(newestFirst)),
    onSettled: () => refreshDocuments(client),
  });
}

export interface TagChange {
  documentId: number;
  tag: Tag;
  on: boolean;
}

const tagChanges = ['documentTags'];

export function useTagDocument() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: tagChanges,
    // One at a time, because each sends the whole set.
    scope: {id: 'documentTags'},
    networkMode: 'always',
    mutationFn: (change: TagChange) => {
      const document = client
        .getQueryData(documentsQuery.queryKey)
        ?.find(({id}) => id === change.documentId);
      if (!document) throw new Error('The document is not in the list');
      const tagIds = withTag(document.tags, change).map(({id}) => id);
      return asUser(
        client,
        api.patch<Document>(`/api/documents/${document.id}`, {tagIds}),
      );
    },
    onMutate: change => setTag(client, change),
    onError: (_, change) => setTag(client, {...change, on: !change.on}),
    onSettled: (_data, _error, {documentId}) => {
      void client.invalidateQueries({queryKey: ['document', documentId]});
      // A refresh would undo the changes that are still waiting.
      if (client.isMutating({mutationKey: tagChanges}) === 1) {
        refreshDocuments(client);
      }
    },
  });
}

function setTag(client: QueryClient, change: TagChange) {
  return changeList(client, list =>
    list.map(document =>
      document.id === change.documentId
        ? {...document, tags: withTag(document.tags, change)}
        : document,
    ),
  );
}

function withTag(tags: Tag[], {tag, on}: TagChange) {
  const others = tags.filter(({id}) => id !== tag.id);
  return on ? [...others, tag].sort(byName) : others;
}

export function byName(a: Tag, b: Tag) {
  return a.name.localeCompare(b.name);
}

function newestFirst(a: DocumentSummary, b: DocumentSummary) {
  return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
}

function putFirst(list: DocumentSummary[], document: DocumentSummary) {
  return [document, ...list.filter(({id}) => id !== document.id)];
}

async function addDocument(client: QueryClient, document: Document) {
  client.setQueryData(['document', document.id], document);
  await changeList(client, list => putFirst(list, document));
  refreshDocuments(client);
}

export async function changeList(
  client: QueryClient,
  change: (list: DocumentSummary[]) => DocumentSummary[],
) {
  // A list on its way was made before this change.
  await client.cancelQueries({queryKey: documentsQuery.queryKey});
  client.setQueryData(documentsQuery.queryKey, list => list && change(list));
}

export function refreshDocuments(client: QueryClient) {
  void client.invalidateQueries({queryKey: documentsQuery.queryKey});
}

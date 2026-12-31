import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {QueryClient} from '@tanstack/react-query';
import {api} from './client';
import {byName, changeList, refreshDocuments} from './documentList';
import {asUser, ignoreMissing} from './session';
import type {Tag} from './types';

const tagsQuery = queryOptions({
  queryKey: ['tags'],
  queryFn: ({client}) => asUser(client, api.get<Tag[]>('/api/tags')),
  networkMode: 'always',
  refetchOnReconnect: true,
  refetchOnMount: 'always',
});

export function useTags() {
  return useQuery(tagsQuery);
}

export function useCreateTag() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (name: string) =>
      asUser(client, api.post<Tag>('/api/tags', {name})),
    onSuccess: tag => changeTags(client, tags => replaceTag(tags, tag)),
    // A name that is taken may belong to a tag this page has not seen.
    onSettled: () => refreshTags(client),
  });
}

export function useUpdateTag() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: ({id, name, color}: Tag) =>
      asUser(client, api.patch<Tag>(`/api/tags/${id}`, {name, color})),
    onSuccess: async tag => {
      await changeTags(client, tags => replaceTag(tags, tag));
      await changeList(client, list =>
        list.map(document =>
          document.tags.some(({id}) => id === tag.id)
            ? {...document, tags: replaceTag(document.tags, tag)}
            : document,
        ),
      );
    },
    onSettled: () => refreshAll(client),
  });
}

/** Takes the tag off every document too. */
export function useDeleteTag() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (id: number) =>
      asUser(client, ignoreMissing(api.delete(`/api/tags/${id}`))),
    onSuccess: async (_, id) => {
      const without = (tags: Tag[]) => tags.filter(tag => tag.id !== id);
      await changeTags(client, without);
      await changeList(client, list =>
        list.map(document => ({...document, tags: without(document.tags)})),
      );
    },
    onSettled: () => refreshAll(client),
  });
}

function replaceTag(tags: Tag[], tag: Tag) {
  return [...tags.filter(({id}) => id !== tag.id), tag].sort(byName);
}

async function changeTags(client: QueryClient, change: (tags: Tag[]) => Tag[]) {
  await client.cancelQueries({queryKey: tagsQuery.queryKey});
  client.setQueryData(tagsQuery.queryKey, tags => tags && change(tags));
}

function refreshTags(client: QueryClient) {
  void client.invalidateQueries({queryKey: tagsQuery.queryKey});
}

function refreshAll(client: QueryClient) {
  refreshTags(client);
  refreshDocuments(client);
  void client.invalidateQueries({queryKey: ['document']});
}

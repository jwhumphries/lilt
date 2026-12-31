import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {QueryClient} from '@tanstack/react-query';
import {api} from './client';
import {meQuery} from './me';
import {useLoginsMutation} from './passkeys';
import {asUser, changeUser} from './session';
import type {Features, User} from './types';

const featuresQuery = queryOptions({
  queryKey: ['features'],
  queryFn: () => api.get<Features>('/api/features'),
  networkMode: 'always',
  refetchOnReconnect: true,
});

/** What this server allows. */
export function useFeatures({enabled = true} = {}) {
  return useQuery({...featuresQuery, enabled});
}

export function useSignIn() {
  return useAccountMutation(
    (body: {email: string; password: string}) =>
      api.post<User>('/api/auth/login', body),
    changeUser,
  );
}

export function useSignUp() {
  return useAccountMutation(
    (body: {displayName: string; email: string; password: string}) =>
      api.post<User>('/api/auth/signup', body),
    changeUser,
  );
}

export function useSignOut() {
  return useAccountMutation(
    () => api.post('/api/auth/logout'),
    client => changeUser(client, null),
  );
}

export function useRequestReset() {
  return useAccountMutation((email: string) =>
    api.post('/api/auth/reset', {email}),
  );
}

/** Ends every session of the account the link is for. */
export function useConfirmReset() {
  return useAccountMutation(
    (body: {token: string; password: string}) =>
      api.post('/api/auth/reset/confirm', body),
    refreshMe,
  );
}

export function useVerifyEmail() {
  return useAccountMutation(
    (token: string) => api.post('/api/auth/verify', {token}),
    refreshMe,
  );
}

/** Sending the current `email` cancels a change that waits for its link. */
export function useUpdateMe() {
  const client = useQueryClient();
  return useAccountMutation(
    (body: {displayName: string} | {email: string}) =>
      asUser(client, api.patch<User>('/api/me', body)),
    async (client, user) => {
      await client.cancelQueries({queryKey: meQuery.queryKey});
      client.setQueryData(meQuery.queryKey, user);
    },
  );
}

export function useResendVerification() {
  const client = useQueryClient();
  return useAccountMutation(() => asUser(client, api.post('/api/me/verify')));
}

export function useSetPassword() {
  return useLoginsMutation((body: {current?: string; password: string}) =>
    api.put('/api/me/password', body),
  );
}

export function useRemovePassword() {
  return useLoginsMutation(() => api.delete('/api/me/password'));
}

export function useDeleteAccount() {
  const client = useQueryClient();
  return useAccountMutation(
    (confirm: string) => asUser(client, api.delete('/api/me', {confirm})),
    client => changeUser(client, null),
  );
}

function useAccountMutation<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>,
  onSuccess?: (client: QueryClient, result: Result) => Promise<void>,
) {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn,
    onSuccess: result => onSuccess?.(client, result),
  });
}

async function refreshMe(client: QueryClient) {
  await client.invalidateQueries({
    queryKey: meQuery.queryKey,
    refetchType: 'all',
  });
}

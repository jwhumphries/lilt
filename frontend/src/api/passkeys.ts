import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import {api} from './client';
import {asUser, changeUser} from './session';
import type {Logins, Passkey, User} from './types';

interface Ceremony<Options> {
  token: string;
  publicKey: Options;
}

const loginsKey = ['logins'];

/** Every way the user can sign in. */
export function useLogins() {
  return useQuery({
    queryKey: loginsKey,
    queryFn: ({client}) => asUser(client, api.get<Logins>('/api/me/logins')),
    networkMode: 'always',
  });
}

export function usePasskeySignIn() {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const [{startAuthentication}, {token, publicKey}] = await Promise.all([
        import('@simplewebauthn/browser'),
        api.post<Ceremony<PublicKeyCredentialRequestOptionsJSON>>(
          '/api/auth/passkey/begin',
        ),
      ]);
      const response = await startAuthentication({optionsJSON: publicKey});
      const query = new URLSearchParams({token});
      return api.post<User>(`/api/auth/passkey/finish?${query}`, response);
    },
    onSuccess: user => changeUser(client, user),
  });
}

/** Adds a passkey with the name given; a blank one becomes "Passkey". */
export function useAddPasskey() {
  return useLoginsMutation(async (name: string) => {
    const [{startRegistration}, {token, publicKey}] = await Promise.all([
      import('@simplewebauthn/browser'),
      api.post<Ceremony<PublicKeyCredentialCreationOptionsJSON>>(
        '/api/me/passkeys/begin',
      ),
    ]);
    const response = await startRegistration({optionsJSON: publicKey});
    const query = new URLSearchParams({token, name});
    return api.post<Passkey>(`/api/me/passkeys/finish?${query}`, response);
  });
}

export function useRenamePasskey() {
  return useLoginsMutation(({id, name}: Pick<Passkey, 'id' | 'name'>) =>
    api.patch<Passkey>(`/api/me/passkeys/${id}`, {name}),
  );
}

export function useDeletePasskey() {
  return useLoginsMutation((id: number) =>
    api.delete(`/api/me/passkeys/${id}`),
  );
}

/**
 * Whether the user closed the browser's prompt or let it time out, which
 * browsers do not tell apart. It needs no error message.
 */
export function isPasskeyCancelled(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'NotAllowedError' || error.name === 'AbortError')
  );
}

/** For whatever changes how the user can sign in. */
export function useLoginsMutation<Input, Result>(
  mutationFn: (input: Input) => Promise<Result>,
) {
  const client = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: Input) => asUser(client, mutationFn(input)),
    onSettled: () => {
      void client.invalidateQueries({queryKey: loginsKey});
    },
  });
}

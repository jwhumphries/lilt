import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, renderHook, waitFor} from '@testing-library/react';
import type {ReactNode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {jsonResponse} from '../test/utils';
import {ApiError} from './client';
import {
  isPasskeyCancelled,
  useAddPasskey,
  useDeletePasskey,
  useLogins,
  usePasskeySignIn,
  useRenamePasskey,
} from './passkeys';
import type {Logins} from './types';

// 'AQID' is the bytes 1, 2, 3 in base64url.
const bytes = new Uint8Array([1, 2, 3]).buffer;
const user = {
  id: 1,
  email: 'ann@lilt.test',
  emailVerified: true,
  displayName: 'Ann',
  admin: false,
};
const passkey = {
  id: 7,
  createdAt: '2030-01-02T03:04:05Z',
  name: 'Phone',
  lastUsedAt: null,
};
const logins = {hasPassword: true, identities: [], passkeys: [passkey]};

const credentials = {create: vi.fn(), get: vi.fn()};

function credential(response: object) {
  return {
    id: 'AQID',
    rawId: bytes,
    type: 'public-key',
    response: {clientDataJSON: bytes, ...response},
    getClientExtensionResults: () => ({}),
  };
}

function answer(routes: Record<string, () => Response>) {
  vi.mocked(fetch).mockImplementation((path, init) => {
    const route = `${init?.method ?? 'GET'} ${path as string}`;
    const respond = routes[route];
    if (!respond) throw new Error(`unexpected request: ${route}`);
    return Promise.resolve(respond());
  });
}

function requests() {
  return vi
    .mocked(fetch)
    .mock.calls.map(
      ([path, init]) => `${init?.method ?? 'GET'} ${path as string}`,
    );
}

function sentBody(call: number): unknown {
  return JSON.parse(vi.mocked(fetch).mock.calls[call]![1]!.body as string);
}

function renderApi<T>(hook: () => T) {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
  });
  const wrapper = ({children}: {children: ReactNode}) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return {client, ...renderHook(hook, {wrapper})};
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('PublicKeyCredential', vi.fn());
  credentials.create.mockReset();
  credentials.get.mockReset();
  Object.defineProperty(navigator, 'credentials', {
    configurable: true,
    value: credentials,
  });
});

describe('passkeys', () => {
  it('signs in and makes the user known at once', async () => {
    credentials.get.mockResolvedValue(
      credential({
        authenticatorData: bytes,
        signature: bytes,
        userHandle: bytes,
      }),
    );
    answer({
      'POST /api/auth/passkey/begin': () =>
        jsonResponse({token: 't-1', publicKey: {challenge: 'AQID'}}),
      'POST /api/auth/passkey/finish?token=t-1': () => jsonResponse(user),
    });
    const {client, result} = renderApi(usePasskeySignIn);
    client.setQueryData(['me'], null);

    await act(() => result.current.mutateAsync());

    expect(client.getQueryData(['me'])).toEqual(user);
    expect(sentBody(1)).toMatchObject({
      id: 'AQID',
      rawId: 'AQID',
      response: {signature: 'AQID', userHandle: 'AQID'},
    });
  });

  it('adds a passkey and refreshes the list', async () => {
    credentials.create.mockResolvedValue(
      credential({attestationObject: bytes}),
    );
    let list: Logins = {...logins, passkeys: []};
    answer({
      'GET /api/me/logins': () => jsonResponse(list),
      'POST /api/me/passkeys/begin': () =>
        jsonResponse({
          token: 't-2',
          publicKey: {challenge: 'AQID', user: {id: 'AQID'}},
        }),
      'POST /api/me/passkeys/finish?token=t-2&name=Ann%27s+phone+%26+co':
        () => {
          list = logins;
          return jsonResponse(passkey, 201);
        },
    });
    const {result} = renderApi(() => ({
      logins: useLogins(),
      add: useAddPasskey(),
    }));
    await waitFor(() => {
      expect(result.current.logins.data?.passkeys).toEqual([]);
    });

    await act(() => result.current.add.mutateAsync("Ann's phone & co"));

    await waitFor(() => {
      expect(result.current.logins.data).toEqual(logins);
    });
  });

  it('renames and removes, and refreshes the list also after a failure', async () => {
    answer({
      'GET /api/me/logins': () => jsonResponse(logins),
      'PATCH /api/me/passkeys/7': () => jsonResponse(passkey),
      'DELETE /api/me/passkeys/7': () =>
        jsonResponse({message: 'this is your only way to sign in'}, 409),
    });
    const {result} = renderApi(() => ({
      logins: useLogins(),
      rename: useRenamePasskey(),
      remove: useDeletePasskey(),
    }));
    const reads = () =>
      requests().filter(request => request === 'GET /api/me/logins').length;
    await waitFor(() => {
      expect(result.current.logins.isSuccess).toBe(true);
    });

    await act(() => result.current.rename.mutateAsync({id: 7, name: 'Phone'}));
    expect(sentBody(1)).toEqual({name: 'Phone'});
    await waitFor(() => {
      expect(reads()).toBe(2);
    });

    act(() => {
      result.current.remove.mutate(7);
    });
    await waitFor(() => {
      expect(result.current.remove.error?.message).toBe(
        'this is your only way to sign in',
      );
    });
    await waitFor(() => {
      expect(reads()).toBe(3);
    });
  });

  it('tells a closed prompt apart from a failure', async () => {
    credentials.get.mockRejectedValue(
      new DOMException('The operation was not allowed.', 'NotAllowedError'),
    );
    answer({
      'POST /api/auth/passkey/begin': () =>
        jsonResponse({token: 't-1', publicKey: {challenge: 'AQID'}}),
    });
    const {result} = renderApi(usePasskeySignIn);

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(isPasskeyCancelled(result.current.error)).toBe(true);
    expect(requests()).toEqual(['POST /api/auth/passkey/begin']);
    expect(isPasskeyCancelled(new ApiError(401, 'no'))).toBe(false);
    expect(isPasskeyCancelled(null)).toBe(false);
  });
});

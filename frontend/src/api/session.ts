import {useEffect} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import type {QueryClient} from '@tanstack/react-query';
import {forgetLeftovers, sessionOf, startSession} from './cacheOwner';
import {ApiError} from './client';
import {meQuery} from './me';
import type {User} from './types';

/** Signs someone in or out. */
export async function changeUser(client: QueryClient, user: User | null) {
  await client.cancelQueries({queryKey: meQuery.queryKey});
  startSession(client, user?.id ?? null);
  client.setQueryData(meQuery.queryKey, user);
}

/** For the page where signing out ends: what the last page showed goes too. */
export function useForgetLastUser() {
  const client = useQueryClient();
  useEffect(() => forgetLeftovers(client), [client]);
}

/**
 * Passes a request through. If the session has ended, nobody is signed in. An
 * answer that arrives after someone signed in or out is for nobody here.
 */
export async function asUser<T>(
  client: QueryClient,
  request: Promise<T>,
): Promise<T> {
  const session = sessionOf(client);
  const isOver = () => sessionOf(client) !== session;
  try {
    const answer = await request;
    if (isOver()) throw new Error('answer for a session that is over');
    return answer;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && !isOver()) {
      await client.cancelQueries({queryKey: meQuery.queryKey});
      client.setQueryData(meQuery.queryKey, null);
    }
    throw error;
  }
}

/** For deletes: what is already gone needs no deleting. */
export async function ignoreMissing(request: Promise<void>): Promise<void> {
  try {
    await request;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

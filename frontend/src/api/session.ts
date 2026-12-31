import type {QueryClient} from '@tanstack/react-query';
import {ApiError} from './client';
import {meQuery} from './me';

/** Passes a request through. If the session has ended, nobody is signed in. */
export async function asUser<T>(
  client: QueryClient,
  request: Promise<T>,
): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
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

import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {renderHook} from '@testing-library/react';
import type {ReactNode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {accountApi, ann} from '../test/accountApi';
import {ApiError} from './client';
import {useDocumentCache} from './document';
import {meQuery} from './me';
import {asUser, changeUser} from './session';
import type {Document} from './types';

const ben = {...ann, id: 2, email: 'ben@lilt.test'};
const song = {id: 5, title: 'Ann’s', revision: 1} as Document;

let client: QueryClient;

beforeEach(async () => {
  client = new QueryClient();
  await changeUser(client, ann);
  client.setQueryData(['documents'], [song]);
});

describe('changing user', () => {
  it.each([null, ben])('keeps nothing of the last one', async next => {
    client.setQueryData(['document', 5], song);
    client.setQueryData(['features'], {email: true});
    await changeUser(client, next);
    expect(client.getQueryData(['me'])).toEqual(next);
    expect(client.getQueryData(['documents'])).toBeUndefined();
    expect(client.getQueryData(['document', 5])).toBeUndefined();
    expect(client.getQueryData(['features'])).toBeDefined();
  });

  it('notices that another tab did it', async () => {
    accountApi({user: ben});
    await client.query({...meQuery, staleTime: 0});
    expect(client.getQueryData(['documents'])).toBeUndefined();
  });

  it('keeps everything for the same user', async () => {
    accountApi({user: ann});
    await client.query({...meQuery, staleTime: 0});
    expect(client.getQueryData(['documents'])).toEqual([song]);
  });
});

describe('answers that come after it', () => {
  it('puts no late document into the cache', async () => {
    const wrapper = ({children}: {children: ReactNode}) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const {result} = renderHook(() => useDocumentCache(), {wrapper});
    const cache = result.current;
    await changeUser(client, ben);
    const refresh = vi.spyOn(client, 'invalidateQueries');

    cache.created(song);
    cache.saved(5, {...song, content: '', scratchpad: ''});
    cache.signedOut();

    expect(client.getQueryData(['document', 5])).toBeUndefined();
    expect(client.getQueryData(['me'])).toEqual(ben);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('gives a late answer to nobody', async () => {
    let answer = (_: Document) => {};
    const late = asUser(client, new Promise<Document>(r => (answer = r)));
    await changeUser(client, ben);
    answer(song);
    await expect(late).rejects.toThrow('session that is over');
  });

  it('does not sign out the next user for a late 401', async () => {
    let refuse = (_: Error) => {};
    const late = asUser(client, new Promise((_, r) => (refuse = r)));
    await changeUser(client, ben);
    refuse(new ApiError(401, 'sign in'));
    await expect(late).rejects.toThrow('sign in');
    expect(client.getQueryData(['me'])).toEqual(ben);
  });
});

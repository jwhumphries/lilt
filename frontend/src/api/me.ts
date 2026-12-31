import {queryOptions, useQuery} from '@tanstack/react-query';
import {noticeUser} from './cacheOwner';
import {api, ApiError} from './client';
import type {User} from './types';

/** The signed-in user, or null when nobody is. */
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async ({client}) => {
    try {
      const user = await api.get<User>('/api/me');
      noticeUser(client, user.id);
      return user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export function useMe() {
  return useQuery(meQuery);
}

/** Asks again on opening the page and on coming back to it. */
export function useFreshMe() {
  return useQuery({...meQuery, staleTime: 0, networkMode: 'always'});
}

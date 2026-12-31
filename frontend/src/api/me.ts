import {queryOptions, useQuery} from '@tanstack/react-query';
import {api, ApiError} from './client';
import type {User} from './types';

/** The signed-in user, or null when nobody is. */
export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async () => {
    try {
      return await api.get<User>('/api/me');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
});

export function useMe() {
  return useQuery(meQuery);
}

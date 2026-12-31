import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {api} from './client';
import {asUser} from './session';

/** Times are RFC 3339, days are UTC as in '2026-12-31', sizes are bytes. */
export interface Stats {
  users: {total: number; new: number; active: number};
  /** Ends today. Starts at the first day counted, at most 30 back. */
  days: DayTotals[];
  storage: Usage;
  written: Usage;
  signups: SignupState;
}

export interface DayTotals {
  day: string;
  visits: number;
  visitors: number;
  signups: number;
}

export interface Usage {
  used: number;
  limit: number;
}

export interface SignupState {
  open: boolean;
  /** The server's settings keep them closed. */
  locked: boolean;
  today: number;
  limit: number;
}

export interface UserUsage {
  id: number;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  lastActive: string | null;
  activeDays: number;
  documents: number;
  words: number;
  bytes: number;
}

const statsQuery = queryOptions({
  queryKey: ['admin', 'stats'],
  queryFn: ({client}) => asUser(client, api.get<Stats>('/api/admin/stats')),
  staleTime: 0,
});

const usersQuery = queryOptions({
  queryKey: ['admin', 'users'],
  queryFn: ({client}) =>
    asUser(client, api.get<UserUsage[]>('/api/admin/users')),
  staleTime: 0,
});

export function useStats() {
  return useQuery(statsQuery);
}

export function useUserUsage() {
  return useQuery(usersQuery);
}

export function useSetSignups() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (open: boolean) => {
      await client.cancelQueries({queryKey: statsQuery.queryKey});
      return asUser(client, api.put<SignupState>('/api/admin/signups', {open}));
    },
    onSuccess: signups => {
      client.setQueryData(
        statsQuery.queryKey,
        stats => stats && {...stats, signups},
      );
    },
  });
}

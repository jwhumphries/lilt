import type {Query, QueryClient} from '@tanstack/react-query';

/** One stay of one user. Every sign-in and sign-out makes a new one. */
interface Session {
  /** Undefined until the server says, null after signing out. */
  userId: number | null | undefined;
}

const sessions = new WeakMap<QueryClient, Session>();

/** Compare two of these to see whether an answer still belongs here. */
export function sessionOf(client: QueryClient): Session {
  const session = sessions.get(client) ?? {userId: undefined};
  sessions.set(client, session);
  return session;
}

export function startSession(client: QueryClient, userId: number | null) {
  sessions.set(client, {userId});
  if (userId === null) forgetLeftovers(client);
  else client.removeQueries({predicate: isPersonal});
}

/** Leaves what the page on screen shows, so that it does not go blank. */
export function forgetLeftovers(client: QueryClient) {
  client.removeQueries({type: 'inactive', predicate: isPersonal});
}

/** For a user the server names. Another tab may have signed in someone else. */
export function noticeUser(client: QueryClient, userId: number) {
  const session = sessionOf(client);
  if (session.userId === undefined) session.userId = userId;
  else if (session.userId !== userId) startSession(client, userId);
}

function isPersonal({queryKey: [name]}: Query) {
  return name !== 'me' && name !== 'features';
}

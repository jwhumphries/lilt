import {vi} from 'vitest';
import type {Features, Logins, User} from '../api/types';
import {jsonResponse} from './utils';

export const ann: User = {
  id: 1,
  email: 'ann@lilt.test',
  emailVerified: true,
  displayName: 'Ann',
  admin: false,
};

type Answer = () => Response | Promise<Response>;

export const noContent = () => new Response(null, {status: 204});
export const refuse = (status: number, message: string) => () =>
  jsonResponse({message}, status);
export const offline = () => Promise.reject(new TypeError('Failed to fetch'));
/** What a proxy says when the server is gone. */
export const badGateway = () => new Response('<html></html>', {status: 502});

/** Someone's account on a server. `on` replaces the answer to one request. */
export function accountApi({
  user = null,
  features,
  logins,
}: {
  user?: User | null;
  features?: Partial<Features>;
  logins?: Partial<Logins>;
} = {}) {
  const state = {
    user,
    logins: {hasPassword: true, identities: [], passkeys: [], ...logins},
  };
  const calls: Array<{request: string; body: unknown}> = [];
  const answers = new Map<string, Answer>([
    [
      'GET /api/me',
      () =>
        state.user
          ? jsonResponse(state.user)
          : jsonResponse({message: 'sign in'}, 401),
    ],
    [
      'GET /api/features',
      () =>
        jsonResponse({
          google: false,
          github: false,
          email: true,
          signups: true,
          ...features,
        }),
    ],
    ['GET /api/me/logins', () => jsonResponse(state.logins)],
  ]);

  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const request = `${init.method ?? 'GET'} ${path}`;
      const body: unknown =
        typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({request, body});
      const answer = answers.get(request);
      if (!answer) throw new Error(`unexpected request: ${request}`);
      return answer();
    }),
  );

  return {
    state,
    on: (request: string, answer: Answer) => {
      answers.set(request, answer);
    },
    bodies: (request: string) =>
      calls.filter(call => call.request === request).map(({body}) => body),
  };
}

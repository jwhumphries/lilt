import {vi} from 'vitest';
import type {DocumentSummary, Tag} from '../api/types';
import {jsonResponse} from './utils';

export const song: Tag = {id: 1, name: 'song', color: 2};
export const poem: Tag = {id: 2, name: 'poem', color: null};

export function makeDocument(
  id: number,
  title: string,
  tags: Tag[] = [],
): DocumentSummary {
  const time = new Date(Date.now() - id * 60_000).toISOString();
  return {
    id,
    title,
    tags,
    description: '',
    wordCount: 40,
    lineCount: id === 1 ? 1 : 8,
    createdAt: time,
    updatedAt: time,
  };
}

type Answer = Response | Promise<Response>;

/** A small server. `on` replaces the answer to one method and path. */
export function fakeApi() {
  const state = {
    documents: [
      makeDocument(1, 'Porch light', [song]),
      makeDocument(2, 'Salt and cedar', [poem]),
      makeDocument(3, ''),
    ],
    tags: [poem, song],
  };
  const calls: Array<{request: string; body: unknown}> = [];
  const answers = new Map<string, () => Answer>();
  let nextId = 10;

  function answer(method: string, path: string, body: unknown): Response {
    const id = Number(/\d+/.exec(path)?.[0]);
    const document = state.documents.find(document => document.id === id);
    const taken = (name: string) =>
      state.tags.some(tag => tag.name === name && tag.id !== id);
    switch (`${method} ${path.replace(/\d+/, ':id')}`) {
      case 'GET /api/me':
        return jsonResponse({id: 1, email: 'a@b.c'});
      case 'GET /api/documents':
        return jsonResponse(state.documents);
      case 'POST /api/documents':
      case 'POST /api/documents/:id/duplicate': {
        const made = {
          ...makeDocument(nextId++, document?.title ?? '', document?.tags),
          updatedAt: new Date().toISOString(),
        };
        state.documents = [made, ...state.documents];
        return jsonResponse(made, 201);
      }
      case 'DELETE /api/documents/:id':
        state.documents = state.documents.filter(one => one !== document);
        return new Response(null, {status: 204});
      case 'PATCH /api/documents/:id': {
        const {tagIds} = body as {tagIds: number[]};
        const tags = state.tags.filter(tag => tagIds.includes(tag.id));
        const changed = {...document!, tags};
        state.documents = state.documents.map(one =>
          one === document ? changed : one,
        );
        return jsonResponse(changed);
      }
      case 'GET /api/tags':
        return jsonResponse(state.tags);
      case 'POST /api/tags': {
        const {name} = body as {name: string};
        if (taken(name)) return jsonResponse({message: 'conflict'}, 409);
        const tag = {id: nextId++, name, color: null};
        state.tags = [...state.tags, tag];
        return jsonResponse(tag, 201);
      }
      case 'PATCH /api/tags/:id': {
        const tag = {...(body as Tag), id};
        if (taken(tag.name)) return jsonResponse({message: 'conflict'}, 409);
        const swap = (one: Tag) => (one.id === id ? tag : one);
        state.tags = state.tags.map(swap);
        state.documents = state.documents.map(one => ({
          ...one,
          tags: one.tags.map(swap),
        }));
        return jsonResponse(tag);
      }
      case 'DELETE /api/tags/:id':
        state.tags = state.tags.filter(tag => tag.id !== id);
        state.documents = state.documents.map(one => ({
          ...one,
          tags: one.tags.filter(tag => tag.id !== id),
        }));
        return new Response(null, {status: 204});
      default:
        return jsonResponse({message: 'not found'}, 404);
    }
  }

  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const body: unknown =
        typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      const request = `${method} ${path}`;
      calls.push({request, body});
      return (await answers.get(request)?.()) ?? answer(method, path, body);
    }),
  );

  return {
    state,
    on: (request: string, reply: () => Answer) => {
      answers.set(request, reply);
    },
    restore: (request: string) => {
      answers.delete(request);
    },
    bodies: (request: string) =>
      calls.filter(call => call.request === request).map(({body}) => body),
  };
}

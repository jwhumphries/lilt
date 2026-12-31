import {vi} from 'vitest';
import type {Document} from '../api/types';
import {jsonResponse} from './utils';

interface Body {
  title?: string;
  content?: string;
  scratchpad?: string;
  revision?: number;
  clientKey?: string;
}

export interface Request {
  method: string;
  path: string;
  body: Body;
  keepalive: boolean;
}

/** What happens to one request instead of the usual. */
type Fault =
  | 'unreachable'
  | 'lost response'
  | {status: number; message: string}
  | Promise<unknown>;

/** Documents behind a stubbed `fetch`, with the server's revision rules. */
export class FakeServer {
  readonly documents = new Map<number, Document>();
  readonly requests: Request[] = [];
  user: {id: number; admin?: boolean} | null = {id: 1};
  /** Who the next sign-in is. */
  signsIn: {id: number} = {id: 1};
  down = false;
  private readonly faults: Fault[] = [];
  private readonly clientKeys = new Map<string, number>();

  constructor() {
    vi.stubGlobal(
      'fetch',
      vi.fn((path: string, init: RequestInit = {}) => this.answer(path, init)),
    );
  }

  add(text: Body = {}): Document {
    const id = this.documents.size + 1;
    const document: Document = {
      id,
      title: text.title ?? '',
      content: text.content ?? '',
      scratchpad: text.scratchpad ?? '',
      revision: text.revision ?? 1,
      description: '',
      rhymeScheme: '',
      tags: [],
      wordCount: 0,
      lineCount: 0,
      createdAt: '2026-12-30T12:00:00Z',
      updatedAt: '2026-12-30T12:00:00Z',
    };
    this.documents.set(id, document);
    return document;
  }

  /** A save from another device. */
  change(id: number, text: Body): Document {
    const before = this.documents.get(id)!;
    const document = {...before, ...text, revision: before.revision + 1};
    this.documents.set(id, document);
    return document;
  }

  /** Applies to the next request, or after those already queued. */
  next(...faults: Fault[]) {
    this.faults.push(...faults);
  }

  sent(method: string) {
    return this.requests.filter(request => request.method === method);
  }

  get titles() {
    return Array.from(this.documents.values(), ({title}) => title);
  }

  private async answer(path: string, init: RequestInit): Promise<Response> {
    const {method = 'GET', body, keepalive = false} = init;
    const request = {
      method,
      path,
      keepalive,
      body: JSON.parse(typeof body === 'string' ? body : '{}') as Body,
    };
    this.requests.push(request);
    if (this.down) throw new TypeError('Failed to fetch');
    const fault = this.faults.shift();
    if (fault === 'unreachable') throw new TypeError('Failed to fetch');
    if (fault instanceof Promise) await fault;
    else if (typeof fault === 'object') {
      return jsonResponse({message: fault.message}, fault.status);
    }
    const response = this.handle(request);
    if (fault === 'lost response') throw new TypeError('Failed to fetch');
    return response;
  }

  private handle({method, path, body}: Request): Response {
    if (path === '/api/features') {
      return jsonResponse({email: true, signups: true});
    }
    if (path === '/api/auth/login') {
      this.user = this.signsIn;
      return jsonResponse(this.user);
    }
    if (path === '/api/auth/logout') {
      this.user = null;
      return new Response(null, {status: 204});
    }
    if (!this.user) return jsonResponse({message: 'sign in'}, 401);
    if (path === '/api/me') return jsonResponse(this.user);
    if (path === '/api/documents') {
      if (method === 'GET') {
        return jsonResponse(Array.from(this.documents.values()).reverse());
      }
      const known = this.clientKeys.get(body.clientKey ?? '');
      if (known) return jsonResponse(this.documents.get(known));
      const document = this.add({...body, revision: 1});
      this.clientKeys.set(body.clientKey ?? '', document.id);
      return jsonResponse(document, 201);
    }
    const id = Number(/^\/api\/documents\/(\d+)/.exec(path)?.[1]);
    const document = this.documents.get(id);
    if (!document) return jsonResponse({message: 'not found'}, 404);
    if (method === 'GET') return jsonResponse(document);
    if (body.revision !== document.revision) return jsonResponse(document, 409);
    const {title, content, scratchpad} = body;
    const {revision, updatedAt} = this.change(id, {title, content, scratchpad});
    return jsonResponse({revision, updatedAt});
  }
}

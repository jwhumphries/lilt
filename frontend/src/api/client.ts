export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

// The browser refuses to finish a larger request once the page is gone.
const maxKeepalive = 64 * 1024;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, {...init, headers});
  if (!res.ok) {
    let message = res.statusText;
    let body: unknown = null;
    try {
      body = await res.json();
      if (isMessageBody(body)) message = body.message;
    } catch {
      // Not JSON; keep the status text.
    }
    throw new ApiError(res.status, message, body);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

function isMessageBody(body: unknown): body is {message: string} {
  return (
    typeof body === 'object' &&
    body !== null &&
    'message' in body &&
    typeof body.message === 'string'
  );
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, data?: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: data === undefined ? undefined : JSON.stringify(data),
    }),
  patch: <T>(path: string, data: unknown) =>
    request<T>(path, {method: 'PATCH', body: JSON.stringify(data)}),
  put: <T>(path: string, data: unknown, signal?: AbortSignal) => {
    const body = JSON.stringify(data);
    const keepalive = new TextEncoder().encode(body).length < maxKeepalive;
    return request<T>(path, {method: 'PUT', body, keepalive, signal});
  },
  delete: <T = void>(path: string, data?: unknown) =>
    request<T>(path, {
      method: 'DELETE',
      body: data === undefined ? undefined : JSON.stringify(data),
    }),
};

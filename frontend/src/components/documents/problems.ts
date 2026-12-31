import {ApiError} from '../../api/client';

/** Why a request failed. Goes after what did not happen. */
export function whyFailed(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Lilt could not be reached. Check your connection.';
  }
  if (error.status === 404) return 'It has been deleted somewhere else.';
  const waits = error.status === 503 && error.body !== null;
  if (error.status < 500 || waits) return `The server said: ${error.message}.`;
  return 'The server had a problem.';
}

export function whyTagFailed(error: unknown, name: string): string {
  if (error instanceof ApiError) {
    if (error.status === 409) {
      return `You already have a tag called “${name.trim()}”. Use another name.`;
    }
    if (error.status === 422) {
      return name.trim()
        ? 'A tag name can have at most 50 characters. Use a shorter one.'
        : 'A tag needs a name. Type one.';
    }
  }
  return `The tag was not saved. ${whyFailed(error)}`;
}

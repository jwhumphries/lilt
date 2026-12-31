import {ApiError} from '../../api/client';

export interface Problem {
  /** The input it is about. Without it, the whole form. */
  field?: string;
  text: string;
}

const minPassword = 8;
const maxPassword = 200;
const maxName = 100;

/** Why a request failed and what to do. */
export function whyNot(error: unknown): string {
  if (error instanceof ApiError) {
    // Without a body the answer is not from Lilt, but from something before it.
    const fromLilt = error.body !== null && error.status !== 500;
    return fromLilt
      ? sentence(error.message)
      : 'The server had a problem. Try again in a minute.';
  }
  if (error instanceof TypeError) {
    return 'Lilt could not be reached. Check your connection, then try again.';
  }
  return 'That did not work in this browser. Try again.';
}

export function isStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status;
}

/** Empty when the server would take it. It counts code points, as here. */
export function passwordProblem(password: string): string {
  const {length} = Array.from(password);
  if (length < minPassword) {
    return `Choose a password of at least ${minPassword} characters.`;
  }
  if (length > maxPassword) {
    return `Choose a password of at most ${maxPassword} characters.`;
  }
  return '';
}

export function nameProblem(name: string): string {
  if (!name.trim()) return 'Type a name.';
  return longNameProblem(name);
}

export function longNameProblem(name: string): string {
  return Array.from(name.trim()).length > maxName
    ? `Choose a name of at most ${maxName} characters.`
    : '';
}

/** The server checks the rest. */
export function emailProblem(email: string): string {
  return /^\S+@\S+$/.test(email.trim())
    ? ''
    : 'Type an email address like name@example.com.';
}

/** The first of these that has a text. */
export function firstProblem(texts: Record<string, string>): Problem | null {
  const found = Object.entries(texts).find(([, text]) => text);
  return found ? {field: found[0], text: found[1]} : null;
}

function sentence(message: string) {
  const text = message.charAt(0).toUpperCase() + message.slice(1);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

import type {Text} from '@codemirror/state';

export const maxTitleLength = 200;
export const maxContentBytes = 200_000;
export const maxScratchpadBytes = 100_000;

interface Measurable {
  length: number;
  toString: () => string;
}

/** Text already over the limit may still shrink. */
export function fits(
  next: Text | string,
  maxBytes: number,
  before: Text | string,
): boolean {
  // A UTF-16 unit is at most three bytes, so most text needs no counting.
  if (next.length * 3 <= maxBytes) return true;
  const bytes = byteLength(next);
  return bytes <= maxBytes || bytes <= byteLength(before);
}

export function titleFits(next: string, before: string): boolean {
  const length = Array.from(next).length;
  return length <= maxTitleLength || length <= Array.from(before).length;
}

function byteLength(text: Measurable): number {
  return new TextEncoder().encode(text.toString()).length;
}

import {addEntry} from '../analysis';
import type {RawDictionary} from '../analysis';
import {createSlicer} from './slices';

const LINES_PER_CHECK = 100;

/** Indexes the dictionary in short slices, so typing is never held up. */
export async function buildDictionary(
  text: string,
  signal: AbortSignal,
): Promise<RawDictionary> {
  const dictionary = new Map<string, string[]>();
  const yieldIfDue = createSlicer();
  let count = 0;
  for (let from = 0; from < text.length;) {
    const newline = text.indexOf('\n', from);
    const to = newline < 0 ? text.length : newline;
    addEntry(dictionary, text.slice(from, to));
    from = to + 1;
    if (++count % LINES_PER_CHECK === 0) {
      await yieldIfDue();
      signal.throwIfAborted();
    }
  }
  return dictionary;
}

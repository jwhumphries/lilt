import {guess} from '../analysis';
import type {Lexicon, Pronunciation} from '../analysis';
import type {DictionaryMessage, DictionaryRequest} from './protocol';

export interface DictionaryOptions {
  /** Called after `lexicon` gains words, never from inside `request`. */
  onUpdate: () => void;
  /** Called once if the dictionary cannot load; words then become guesses. */
  onError: () => void;
}

export interface Dictionary {
  lexicon: Lexicon;
  request(words: string[]): void;
  dispose(): void;
}

function startWorker(): Worker {
  return new Worker(new URL('./dictionary.worker.ts', import.meta.url), {
    type: 'module',
  });
}

export function createDictionary(
  {onUpdate, onError}: DictionaryOptions,
  createWorker: () => Worker = startWorker,
): Dictionary {
  const answers = new Map<string, Pronunciation>();
  const pending = new Set<string>();
  const worker = createWorker();
  let nextId = 1;
  let failed = false;
  let disposed = false;

  function guessPending() {
    if (disposed || pending.size === 0) return;
    for (const word of pending) answers.set(word, guess(word));
    pending.clear();
    onUpdate();
  }

  function fail() {
    if (failed || disposed) return;
    failed = true;
    worker.terminate();
    onError();
    guessPending();
  }

  worker.addEventListener('error', fail);
  worker.addEventListener(
    'message',
    ({data}: MessageEvent<DictionaryMessage>) => {
      if (failed || disposed) return;
      if ('failed' in data) {
        fail();
        return;
      }
      for (const [word, pronunciation] of data.entries) {
        answers.set(word, pronunciation);
        pending.delete(word);
      }
      onUpdate();
    },
  );

  return {
    lexicon: {get: word => answers.get(word)},
    request(words) {
      if (disposed) return;
      const fresh = [...new Set(words)].filter(
        word => !answers.has(word) && !pending.has(word),
      );
      if (fresh.length === 0) return;
      for (const word of fresh) pending.add(word);
      if (failed) {
        queueMicrotask(guessPending);
        return;
      }
      const message: DictionaryRequest = {id: nextId++, words: fresh};
      worker.postMessage(message);
    },
    dispose() {
      disposed = true;
      worker.terminate();
    },
  };
}

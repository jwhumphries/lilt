import {guess, pronounce} from '../analysis';
import type {Lexicon, Pronunciation} from '../analysis';
import {fetchDictionary} from '../api/dictionary';
import {buildDictionary} from './build';

export interface DictionaryOptions {
  /** Called once, when `lexicon` starts to answer: after `onError` if any. */
  onReady: () => void;
  /** Called if the dictionary cannot load; every word is then a guess. */
  onError: () => void;
}

export interface Dictionary {
  /** Answers nothing until ready, then every word. */
  lexicon: Lexicon;
  dispose(): void;
}

export function createDictionary(
  {onReady, onError}: DictionaryOptions,
  load: () => Promise<string> = fetchDictionary,
): Dictionary {
  const answers = new Map<string, Pronunciation>();
  const disposal = new AbortController();
  const {signal} = disposal;
  let lookup: ((word: string) => Pronunciation) | null = null;

  async function start() {
    try {
      const text = await load();
      signal.throwIfAborted();
      const dictionary = await buildDictionary(text, signal);
      lookup = word => pronounce(word, dictionary);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      lookup = guess;
      onError();
    }
    if (!signal.aborted) onReady();
  }
  void start();

  return {
    lexicon: {
      get(word) {
        if (!lookup) return undefined;
        let answer = answers.get(word);
        if (!answer) {
          answer = lookup(word);
          answers.set(word, answer);
        }
        return answer;
      },
    },
    dispose: () => disposal.abort(),
  };
}

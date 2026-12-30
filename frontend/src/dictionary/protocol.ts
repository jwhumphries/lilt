import type {Pronunciation} from '../analysis';

export interface DictionaryRequest {
  id: number;
  words: string[];
}

export interface DictionaryAnswer {
  id: number;
  entries: Array<[string, Pronunciation]>;
}

export interface DictionaryFailure {
  failed: true;
}

export type DictionaryMessage = DictionaryAnswer | DictionaryFailure;

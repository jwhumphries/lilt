import {parseDictionary, pronounce} from '..';
import type {Lexicon} from '..';
import asset from '../../assets/cmudict.txt.gz?url&inline';

const base64 = asset.slice(asset.indexOf(',') + 1);

export const gzippedDictionary = Uint8Array.from(atob(base64), char =>
  char.charCodeAt(0),
);

const unzipped = new Blob([gzippedDictionary])
  .stream()
  .pipeThrough(new DecompressionStream('gzip'));

export const dictionary = parseDictionary(await new Response(unzipped).text());

/** A new lexicon that answers every word, noting each question. */
export function fullLexicon(): Lexicon & {asked: string[]} {
  const asked: string[] = [];
  return {
    asked,
    get(word) {
      asked.push(word);
      return pronounce(word, dictionary);
    },
  };
}

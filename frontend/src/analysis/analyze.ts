import {FUNCTION_WORDS} from './functionWords';
import {isVowel} from './phones';
import {rhymeKeys, rhymeStanzas} from './rhyme';
import {headingText} from './stanzas';
import {readIambic, syllableCosts} from './stress';
import type {Lexicon, LineAnalysis, Pronunciation, WordAnalysis} from './types';
import {normalize, tokenize} from './words';

interface CachedLine {
  line: Omit<LineAnalysis, 'rhyme'>;
  keys: string[] | null;
  complete: boolean;
}

function firstConsonant(word: string, said: Pronunciation): string | null {
  const phone = said.phones[0]?.[0];
  if (phone === undefined || isVowel(phone)) return null;
  return FUNCTION_WORDS.has(word) ? null : phone;
}

function analyzeLine(text: string, lexicon: Lexicon): CachedLine {
  const blank = text.trim() === '';
  if (blank || headingText(text) !== null) {
    return {
      line: {
        kind: blank ? 'blank' : 'heading',
        words: [],
        syllables: 0,
        approximate: false,
      },
      keys: null,
      complete: true,
    };
  }

  const entries = tokenize(text).map(token => {
    const word = normalize(token.text);
    const said = lexicon.get(word);
    return {
      token,
      word,
      said,
      costs: said ? syllableCosts(word, said) : [],
      sound: said ? firstConsonant(word, said) : null,
    };
  });
  const beats = readIambic(entries.flatMap(entry => entry.costs));
  const sounds = entries.map(entry => entry.sound);

  let beat = 0;
  const words = entries.map(({token, said, costs, sound}): WordAnalysis => ({
    ...token,
    syllables: said?.syllables ?? null,
    source: said?.source ?? 'unknown',
    alliterates:
      sound !== null && sounds.indexOf(sound) !== sounds.lastIndexOf(sound),
    beats: beats.slice(beat, (beat += costs.length)),
  }));

  const complete = entries.every(entry => entry.said !== undefined);
  const last = entries.at(-1);
  return {
    line: {
      kind: 'lyric',
      words,
      syllables: complete
        ? words.reduce((sum, word) => sum + (word.syllables ?? 0), 0)
        : 0,
      approximate: complete && words.some(word => word.source === 'unknown'),
    },
    keys: last?.said ? rhymeKeys(last.word, last.said) : null,
    complete,
  };
}

const caches = new WeakMap<Lexicon, Map<string, CachedLine>>();

/**
 * Lines whose words are all answered are kept until they leave the document.
 * The others are redone each time, so a lexicon can start to answer later.
 */
export function analyze(content: string, lexicon: Lexicon): LineAnalysis[] {
  const before = caches.get(lexicon);
  const cache = new Map<string, CachedLine>();
  const lines = content.split('\n').map(text => {
    const found = cache.get(text) ?? before?.get(text);
    const result = found ?? analyzeLine(text, lexicon);
    if (result.complete) cache.set(text, result);
    return result;
  });
  caches.set(lexicon, cache);

  const rhymes = rhymeStanzas(
    lines.map(({line, keys}) => (line.kind === 'lyric' ? {keys} : null)),
  );
  return lines.map(({line}, i) => ({...line, rhyme: rhymes[i] ?? null}));
}

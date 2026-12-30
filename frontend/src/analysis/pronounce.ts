import {countVowels} from './phones';
import type {Pronunciation} from './types';

/** Each word's pronunciations as written in cmudict, such as `AH0 B AH1 V`. */
export type RawDictionary = ReadonlyMap<string, readonly string[]>;

/** Adds one line of cmudict.dict. */
export function addEntry(dictionary: Map<string, string[]>, line: string) {
  const comment = line.indexOf(' #');
  const entry = (comment < 0 ? line : line.slice(0, comment)).trim();
  const space = entry.indexOf(' ');
  if (space < 0) return;
  const word = entry.slice(0, space).replace(/\(\d\)$/, '');
  const phones = entry.slice(space + 1);
  const known = dictionary.get(word);
  if (known) known.push(phones);
  else dictionary.set(word, [phones]);
}

export function parseDictionary(text: string): RawDictionary {
  const dictionary = new Map<string, string[]>();
  for (const line of text.split('\n')) addEntry(dictionary, line);
  return dictionary;
}

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(
  ' ',
);

function spellNumber(n: number): string[] {
  if (n < 20) return [ONES[n]!];
  const rest = (divisor: number) =>
    n % divisor ? spellNumber(n % divisor) : [];
  if (n < 100) return [TENS[Math.floor(n / 10)]!, ...rest(10)];
  if (n >= 1100 && n < 2000) {
    const century = spellNumber(Math.floor(n / 100));
    if (n % 100 === 0) return [...century, 'hundred'];
    return [...century, ...(n % 100 < 10 ? ['oh'] : []), ...rest(100)];
  }
  if (n < 1000) return [ONES[Math.floor(n / 100)]!, 'hundred', ...rest(100)];
  return [ONES[Math.floor(n / 1000)]!, 'thousand', ...rest(1000)];
}

function guessSyllables(word: string): number {
  const s = word.replace(/[^a-z]/g, '');
  if (!s) return 0;
  const count = (pattern: RegExp) => s.match(pattern)?.length ?? 0;
  let n = count(/[aeiouy]+/g);
  if (/[^aeiouy]e$/.test(s) && !/[^aeiouyl]le$/.test(s)) n--;
  if (/[^aeiouytd]ed$/.test(s)) n--;
  if (/[^aeiouyscgzx]es$/.test(s) && !/(sh|ch|[^aeiouyl]l)es$/.test(s)) n--;
  n += count(/i[ao](?!u)/g) - count(/[tcsg]i[ao]/g);
  n += count(/[^q]u[ao]|eo(?!u)|ying/g);
  if (/[^aeiouy]sms?$/.test(s)) n++;
  return Math.max(1, n);
}

const NUMBER = /^\d{1,4}$/;

/** What a word gets when there is no dictionary at all. */
export function guess(word: string): Pronunciation {
  const spelled = NUMBER.test(word) ? spellNumber(Number(word)) : [word];
  return {
    source: 'guess',
    phones: [],
    syllables: spelled.reduce((sum, part) => sum + guessSyllables(part), 0),
  };
}

type AddSounds = (phones: string[]) => string[];

const append =
  (...sounds: string[]): AddSounds =>
  phones => [...phones, ...sounds];

const addPlural: AddSounds = phones => {
  const last = phones.at(-1)!;
  if (/^(S|Z|SH|ZH|CH|JH)$/.test(last)) return [...phones, 'IH0', 'Z'];
  return [...phones, /^(P|T|K|F|TH)$/.test(last) ? 'S' : 'Z'];
};

const addPast: AddSounds = phones => {
  const last = phones.at(-1)!;
  if (/^[TD]$/.test(last)) return [...phones, 'IH0', 'D'];
  return [...phones, /^(P|K|F|S|SH|CH|TH)$/.test(last) ? 'T' : 'D'];
};

const SUFFIXES: Array<[string, AddSounds]> = [
  ["'s", addPlural],
  ["s'", addPlural],
  ['ed', addPast],
  ['ing', append('IH0', 'NG')],
  ['es', addPlural],
  ['s', addPlural],
  ['er', append('ER0')],
  ['est', append('AH0', 'S', 'T')],
  ['ly', append('L', 'IY0')],
  ['ness', append('N', 'AH0', 'S')],
  ['less', append('L', 'AH0', 'S')],
];

function stems(base: string): string[] {
  const found = [base, `${base}e`];
  if (base.length > 2 && base.at(-1) === base.at(-2)) {
    found.push(base.slice(0, -1));
  }
  if (base.endsWith('i')) found.push(`${base.slice(0, -1)}y`);
  return found.filter(stem => stem.length >= 2);
}

function sounded(source: 'dict' | 'derived', phones: string[][]) {
  return {source, phones, syllables: countVowels(phones[0]!)};
}

/** Looks up a normalised word by the order in SPEC.md section 6.2. */
export function pronounce(
  word: string,
  dictionary: RawDictionary,
): Pronunciation {
  const find = (key: string) =>
    dictionary.get(key)?.map(phones => phones.split(' '));

  if (NUMBER.test(word)) {
    const parts = spellNumber(Number(word)).map(part => find(part)?.[0]);
    if (parts.every(part => part !== undefined)) {
      return sounded('derived', [parts.flat()]);
    }
    return guess(word);
  }
  if (/\p{Nd}/u.test(word)) {
    return {source: 'unknown', phones: [], syllables: null};
  }

  const bare = word.replace(/^'+|'+$/g, '');
  const known = find(word) ?? find(bare);
  if (known) return sounded('dict', known);

  if (word.endsWith("in'")) {
    const {phones} = pronounce(`${word.slice(0, -1)}g`, dictionary);
    if (phones.length > 0) {
      return sounded(
        'derived',
        phones.map(p => (p.at(-1) === 'NG' ? [...p.slice(0, -1), 'N'] : p)),
      );
    }
  }

  for (const [suffix, addSounds] of SUFFIXES) {
    if (!bare.endsWith(suffix) || bare.length <= suffix.length + 1) continue;
    for (const stem of stems(bare.slice(0, -suffix.length))) {
      const phones = find(stem);
      if (phones) return sounded('derived', phones.map(addSounds));
    }
  }
  return guess(word);
}

import type {WordPhonetics} from '../api/analyze';
import type {DocumentFull} from '../api/documents';

const RHYME_COLORS = [
  'var(--color-rhyme-a)',
  'var(--color-rhyme-b)',
  'var(--color-rhyme-c)',
  'var(--color-rhyme-d)',
  'var(--color-rhyme-e)',
  'var(--color-rhyme-f)',
  'var(--color-rhyme-g)',
];

export const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'is',
  'it',
  'by',
  'as',
  'if',
  'so',
  'no',
  'not',
  'nor',
  'be',
  'am',
  'are',
  'was',
  'were',
  'do',
  'did',
  'has',
  'had',
  'my',
  'his',
  'her',
  'its',
  'our',
  'your',
  'we',
  'he',
  'she',
  'me',
  'him',
  'us',
  'i',
]);

const VOWEL_PHONEMES = new Set([
  'AA',
  'AE',
  'AH',
  'AO',
  'AW',
  'AY',
  'EH',
  'ER',
  'EY',
  'IH',
  'IY',
  'OW',
  'OY',
  'UH',
  'UW',
]);

export function stripPunctuation(word: string): string {
  return word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
}

export function getRhymeKey(phonemes: string): string {
  const parts = phonemes.split(' ');
  let lastStressIdx = -1;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/[12]$/.test(parts[i])) {
      lastStressIdx = i;
      break;
    }
  }
  return lastStressIdx === -1 ? phonemes : parts.slice(lastStressIdx).join(' ');
}

function indexToLabel(idx: number): string {
  let label = '';
  let n = idx;
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

export function computeRhymeScheme(
  stanzas: DocumentFull['stanzas'],
  phonetics: Record<string, WordPhonetics>,
): {scheme: Record<number, string>; colors: Record<string, string>} {
  const lineEndings: Array<{lineId: number; word: string}> = [];
  for (const stanza of stanzas ?? []) {
    for (const line of stanza.lines) {
      const words = line.content.split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        lineEndings.push({
          lineId: line.id,
          word: stripPunctuation(words[words.length - 1]),
        });
      }
    }
  }

  const groups = new Map<string, number[]>();
  for (const {lineId, word} of lineEndings) {
    if (!word) continue;
    const ph = phonetics[word]?.phonemes;
    const key = ph ? getRhymeKey(ph) : `__${word}`;
    const group = groups.get(key) ?? [];
    group.push(lineId);
    groups.set(key, group);
  }

  const scheme: Record<number, string> = {};
  const colors: Record<string, string> = {};
  let idx = 0;
  for (const lineIds of groups.values()) {
    if (lineIds.length >= 2) {
      const letter = indexToLabel(idx);
      colors[letter] = RHYME_COLORS[idx % RHYME_COLORS.length];
      for (const id of lineIds) scheme[id] = letter;
      idx++;
    } else {
      scheme[lineIds[0]] = '-';
    }
  }

  return {scheme, colors};
}

export function getFirstConsonantSound(phonemes: string | null): string | null {
  if (!phonemes) return null;
  const first = phonemes.split(' ')[0].replace(/[012]$/, '');
  if (VOWEL_PHONEMES.has(first)) return null;
  return first;
}

export function findAlliterations(
  words: string[],
  phonetics: Record<string, WordPhonetics>,
): boolean[] {
  const sounds = words.map(w => {
    const clean = stripPunctuation(w);
    if (STOP_WORDS.has(clean)) return null;
    return getFirstConsonantSound(phonetics[clean]?.phonemes ?? null);
  });

  return sounds.map((sound, i) => {
    if (sound === null) return false;
    return sounds.some((s, j) => j !== i && s === sound);
  });
}

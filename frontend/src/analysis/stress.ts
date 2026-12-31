import {FUNCTION_WORDS} from './functionWords';
import {isVowel} from './phones';
import type {Beat, Pronunciation} from './types';

/** The price of reading a syllable weak or strong. */
interface Cost {
  weak: number;
  strong: number;
}

const FREE: Cost = {weak: 0, strong: 0};
const CONTENT: Cost = {weak: 3, strong: 0};
const FUNCTION: Cost = {weak: 0, strong: 1};
const BY_STRESS: Record<string, Cost> = {
  '0': {weak: 0, strong: 8},
  '1': {weak: 8, strong: 0},
  '2': {weak: 2, strong: 0},
};
const REPEAT = 4;
const START_STRONG = 2;
const END_WEAK = 1;

export function syllableCosts(word: string, said: Pronunciation): Cost[] {
  if (said.source === 'unknown') return [FREE];
  const single = FUNCTION_WORDS.has(word) ? FUNCTION : CONTENT;
  const phones = said.phones[0];
  if (!phones) {
    const n = said.syllables ?? 0;
    return n === 1 ? [single] : Array.from({length: n}, () => FREE);
  }
  const vowels = phones.filter(isVowel);
  if (vowels.length === 1) return [single];
  return vowels.map(vowel => BY_STRESS[vowel.at(-1)!]!);
}

interface Reading {
  cost: number;
  beat: Beat;
  previous: Reading | null;
}

function extend(
  strong: boolean,
  cost: number,
  alternate: Reading,
  repeat: Reading,
): Reading {
  const flagged = repeat.cost + REPEAT < alternate.cost;
  const previous = flagged ? repeat : alternate;
  return {
    cost: previous.cost + cost + (flagged ? REPEAT : 0),
    beat: {strong, flagged},
    previous,
  };
}

/** The cheapest iambic reading, one beat per syllable. */
export function readIambic(costs: Cost[]): Beat[] {
  const [first, ...rest] = costs;
  if (!first) return [];
  let weak: Reading = {
    cost: first.weak,
    beat: {strong: false, flagged: false},
    previous: null,
  };
  let strong: Reading = {
    cost: first.strong + START_STRONG,
    beat: {strong: true, flagged: true},
    previous: null,
  };
  for (const cost of rest) {
    [weak, strong] = [
      extend(false, cost.weak, strong, weak),
      extend(true, cost.strong, weak, strong),
    ];
  }
  const beats: Beat[] = [];
  let step: Reading | null = weak.cost + END_WEAK < strong.cost ? weak : strong;
  for (; step; step = step.previous) beats.push(step.beat);
  return beats.reverse();
}

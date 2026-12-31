import {rhymeKey} from './phones';
import type {LineAnalysis, Pronunciation} from './types';

const COLORS = 6;

export function rhymeKeys(word: string, said: Pronunciation): string[] {
  if (said.phones.length === 0) return [`=${word}`];
  return [...new Set(said.phones.map(rhymeKey))];
}

function letters(index: number): string {
  const last = String.fromCharCode(65 + (index % 26));
  return index < 26 ? last : letters(Math.floor(index / 26) - 1) + last;
}

interface Group {
  keys: string[];
  size: number;
  rhyme: LineAnalysis['rhyme'];
}

/** A lyric line's rhyme keys, or null keys when it cannot rhyme. */
interface RhymeLine {
  keys: string[] | null;
}

/** Letters start again after each null, a line that is not a lyric. */
export function rhymeStanzas(
  lines: Array<RhymeLine | null>,
): Array<LineAnalysis['rhyme']> {
  const rhymes: Array<LineAnalysis['rhyme']> = [];
  let stanza: Array<string[] | null> = [];
  for (const line of lines) {
    if (line) {
      stanza.push(line.keys);
      continue;
    }
    rhymes.push(...rhymeStanza(stanza), null);
    stanza = [];
  }
  return [...rhymes, ...rhymeStanza(stanza)];
}

function rhymeStanza(
  lines: Array<string[] | null>,
): Array<LineAnalysis['rhyme']> {
  const byKey = new Map<string, Group>();
  const groups = lines.map(keys => {
    if (!keys) return null;
    const hit = keys.find(key => byKey.has(key));
    if (hit === undefined) {
      const group: Group = {keys, size: 1, rhyme: null};
      for (const key of keys) byKey.set(key, group);
      return group;
    }
    const group = byKey.get(hit)!;
    for (const key of group.keys) if (key !== hit) byKey.delete(key);
    group.keys = [hit];
    group.size++;
    return group;
  });

  let named = 0;
  return groups.map(group => {
    if (!group || group.size < 2) return null;
    if (!group.rhyme) {
      group.rhyme = {letter: letters(named), color: (named % COLORS) + 1};
      named++;
    }
    return group.rhyme;
  });
}

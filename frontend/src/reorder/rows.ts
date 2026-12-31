import type {LineAnalysis, Stanza} from '../analysis';
import {documentLine} from './moves';

/** A lyric line as Reorder shows it. */
export interface Row {
  /** Follows the line through moves, so its element and drag survive them. */
  id: string;
  text: string;
  /** Zero-based, in the document. */
  at: number;
  /** Where the last word is, to colour it. */
  endFrom: number;
  endTo: number;
  rhyme: LineAnalysis['rhyme'];
}

export interface RowGroup {
  id: string;
  heading: string | null;
  at: number;
  lines: Row[];
}

export function toRows(
  stanzas: Stanza[],
  analysis: LineAnalysis[],
): RowGroup[] {
  const uniqueId = createIds();
  return stanzas.map(({heading, lines, from}, stanza) => ({
    id: uniqueId(`stanza:${heading ?? ''}`),
    heading,
    at: from,
    lines: lines.map((text, line) => {
      const at = documentLine(stanzas, {stanza, line});
      const last = analysis[at]?.words.at(-1);
      return {
        id: uniqueId(`line:${text}`),
        text,
        at,
        endFrom: last?.from ?? text.length,
        endTo: last?.to ?? text.length,
        rhyme: analysis[at]?.rhyme ?? null,
      };
    }),
  }));
}

/** Hands the letters out again by first appearance, after a move. */
export function reletter(groups: RowGroup[]): RowGroup[] {
  const rows = groups.flatMap(({lines}) => lines);
  const before = firstRhymes(rows.toSorted((a, b) => a.at - b.at));
  const after = firstRhymes(rows).map(({letter}) => letter);
  return groups.map(group => ({
    ...group,
    lines: group.lines.map(row => ({
      ...row,
      rhyme: row.rhyme && before[after.indexOf(row.rhyme.letter)]!,
    })),
  }));
}

function firstRhymes(rows: Row[]) {
  const byLetter = new Map(
    rows.flatMap(({rhyme}) => (rhyme ? [[rhyme.letter, rhyme] as const] : [])),
  );
  return [...byLetter.values()];
}

function createIds() {
  const seen = new Map<string, number>();
  return (name: string) => {
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    return `${count}:${name}`;
  };
}

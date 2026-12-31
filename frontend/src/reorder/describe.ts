import type {Spot} from './moves';

interface Group {
  heading: string | null;
  lines: unknown[];
}

/** "Line 3 of 4, Chorus" or "Stanza 2 of 3, Chorus". */
export function describe(groups: Group[], {stanza, line}: Spot): string {
  const {heading, lines} = groups[stanza]!;
  if (line === null) {
    const place = `Stanza ${stanza + 1} of ${groups.length}`;
    return heading === null ? place : `${place}, ${heading}`;
  }
  const name = heading ?? `stanza ${stanza + 1}`;
  return `Line ${line + 1} of ${lines.length}, ${name}`;
}

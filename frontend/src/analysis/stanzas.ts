export interface Stanza {
  heading: string | null;
  lines: string[];
  from: number;
}

const HEADING = /^\[([^[\]]+)\]$/;

export function headingText(line: string): string | null {
  return HEADING.exec(line.trim())?.[1] ?? null;
}

export function parseStanzas(content: string): Stanza[] {
  const stanzas: Stanza[] = [];
  let current: Stanza | null = null;
  for (const [from, line] of content.split('\n').entries()) {
    if (line.trim() === '') {
      current = null;
      continue;
    }
    const heading = headingText(line);
    if (current === null || heading !== null) {
      current = {heading, lines: [], from};
      stanzas.push(current);
    }
    if (heading === null) current.lines.push(line);
  }
  return stanzas;
}

export function serializeStanzas(stanzas: Stanza[]): string {
  return stanzas
    .map(({heading, lines}) =>
      heading === null ? lines : [`[${heading}]`, ...lines],
    )
    .filter(lines => lines.length > 0)
    .map(lines => lines.join('\n'))
    .join('\n\n');
}

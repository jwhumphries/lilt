import {parseStanzas, serializeStanzas} from '../analysis';
import type {Stanza} from '../analysis';

/** A place in a list of stanzas. `line` is null for the stanza itself. */
export interface Spot {
  stanza: number;
  line: number | null;
}

/** New text and the selection to go with it, for `editor.replaceContent`. */
export interface TextEdit {
  content: string;
  selection: {anchor: number; head?: number};
}

export interface Arrangement {
  stanzas: Stanza[];
  spot: Spot;
}

interface Group {
  heading: string | null;
  lines: unknown[];
}

/** The stanza and line at a document line, or the ones just above a blank. */
export function spotAt(stanzas: Stanza[], line: number): Spot | null {
  if (stanzas.length === 0) return null;
  const stanza = Math.max(
    stanzas.findLastIndex(({from}) => from <= line),
    0,
  );
  const {from, heading, lines} = stanzas[stanza]!;
  const index = Math.max(line, from) - from - headingRows(heading);
  if (index < 0 || lines.length === 0) return {stanza, line: null};
  return {stanza, line: Math.min(index, lines.length - 1)};
}

export function documentLine(stanzas: Stanza[], {stanza, line}: Spot): number {
  const {from, heading} = stanzas[stanza]!;
  return line === null ? from : from + headingRows(heading) + line;
}

/** The next place to select, passing over stanzas that have no lines. */
export function pick(groups: Group[], spot: Spot, by: 1 | -1): Spot {
  const next = moveHeld(groups, spot, by);
  if (next.line === null || next.stanza === spot.stanza) return next;
  let {stanza} = next;
  while (groups[stanza]?.lines.length === 0) stanza += by;
  const lines = groups[stanza]?.lines;
  return lines ? {stanza, line: by > 0 ? 0 : lines.length - 1} : spot;
}

/** The next place for what is held at `spot`, in `groups` as they look now. */
export function moveHeld(groups: Group[], spot: Spot, by: 1 | -1): Spot {
  const stanza = spot.stanza + by;
  if (spot.line !== null) {
    const line = spot.line + by;
    if (line >= 0 && line < groups[spot.stanza]!.lines.length) {
      return {stanza: spot.stanza, line};
    }
  }
  const next = groups[stanza];
  if (!next) return spot;
  if (spot.line === null) return {stanza, line: null};
  return {stanza, line: by > 0 ? 0 : next.lines.length};
}

/**
 * Takes out what is at `from` and puts it at `to`, a place in what is left.
 * An emptied stanza stays in the list, so the places of the others hold.
 */
export function move<G extends Group>(groups: G[], from: Spot, to: Spot): G[] {
  if (from.line === null || to.line === null) {
    const rest = groups.toSpliced(from.stanza, 1);
    return rest.toSpliced(to.stanza, 0, groups[from.stanza]!);
  }
  const taken = groups[from.stanza]!.lines[from.line];
  const {line} = to;
  const without = replaceLines(groups, from.stanza, lines =>
    lines.toSpliced(from.line!, 1),
  );
  return replaceLines(without, to.stanza, lines =>
    lines.toSpliced(line, 0, taken),
  );
}

/** Deletes what is at `spot` and selects its neighbour. */
export function remove(stanzas: Stanza[], spot: Spot): Arrangement {
  const {stanza, line} = spot;
  if (line !== null) {
    const left = replaceLines(stanzas, stanza, lines =>
      lines.toSpliced(line, 1),
    );
    const {heading, lines} = left[stanza]!;
    if (lines.length > 0) {
      const next = Math.min(line, lines.length - 1);
      return {stanzas: left, spot: {stanza, line: next}};
    }
    if (heading !== null) return {stanzas: left, spot: {stanza, line: null}};
  }
  const left = stanzas.toSpliced(stanza, 1);
  const next = Math.min(stanza, Math.max(left.length - 1, 0));
  const count = left[next]?.lines.length ?? 0;
  const nextLine = next < stanza ? count - 1 : 0;
  return {
    stanzas: left,
    spot: {stanza: next, line: line === null || count === 0 ? null : nextLine},
  };
}

export function duplicateLine(
  stanzas: Stanza[],
  stanza: number,
  line: number,
): Arrangement {
  return {
    stanzas: replaceLines(stanzas, stanza, lines =>
      lines.toSpliced(line, 0, lines[line]!),
    ),
    spot: {stanza, line: line + 1},
  };
}

/** Sets the heading; an empty name removes it. */
export function rename(
  stanzas: Stanza[],
  stanza: number,
  name: string,
): Arrangement {
  const heading = cleanName(name) || null;
  return {
    stanzas: stanzas.with(stanza, {...stanzas[stanza]!, heading}),
    spot: {stanza, line: null},
  };
}

/** A heading cannot hold brackets or line breaks. */
export function cleanName(name: string): string {
  return name.replace(/[[\]\r\n]/g, '').trim();
}

/** Writes the stanzas out, with the cursor at the start of `spot`. */
export function toEdit({stanzas, spot}: Arrangement): TextEdit {
  const content = serializeStanzas(stanzas);
  const written = (stanza: Stanza) =>
    stanza.heading !== null || stanza.lines.length > 0;
  const stanza = stanzas.slice(0, spot.stanza).filter(written).length;
  const tidy = parseStanzas(content);
  const line = tidy[stanza] ? documentLine(tidy, {...spot, stanza}) : 0;
  return {content, selection: {anchor: lineStart(content.split('\n'), line)}};
}

/** Copies the stanza at a document line, directly after it. */
export function duplicateStanza(content: string, line: number): TextEdit {
  const at = stanzaAt(content, line);
  if (!at) return {content, selection: {anchor: 0}};
  const copy = content.split('\n').slice(at.from, at.end);
  const {lines, from} = insertStanza(content, at.end, copy);
  return {
    content: lines.join('\n'),
    selection: {anchor: lineStart(lines, from)},
  };
}

/** Adds a heading after the stanza at a document line, its name selected. */
export function newStanza(
  content: string,
  line: number,
  name = 'New stanza',
): TextEdit {
  const heading = cleanName(name);
  const at = stanzaAt(content, line);
  const {lines, from} = at
    ? insertStanza(content, at.end, [`[${heading}]`])
    : {lines: [`[${heading}]`], from: 0};
  const anchor = lineStart(lines, from) + 1;
  return {
    content: lines.join('\n'),
    selection: {anchor, head: anchor + heading.length},
  };
}

function stanzaAt(content: string, line: number) {
  const stanzas = parseStanzas(content);
  const spot = spotAt(stanzas, line);
  if (!spot) return null;
  const {from, heading, lines} = stanzas[spot.stanza]!;
  return {from, end: from + headingRows(heading) + lines.length};
}

/** Leaves every other line as it is, blank ones included. */
function insertStanza(content: string, at: number, stanza: string[]) {
  const lines = content.split('\n');
  const next = lines[at];
  const after = next === undefined || next.trim() === '' ? [] : [''];
  return {
    lines: lines.toSpliced(at, 0, '', ...stanza, ...after),
    from: at + 1,
  };
}

function lineStart(lines: string[], line: number): number {
  return lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);
}

function headingRows(heading: string | null): number {
  return heading === null ? 0 : 1;
}

function replaceLines<G extends Group>(
  groups: G[],
  index: number,
  change: (lines: G['lines']) => G['lines'],
): G[] {
  const group = groups[index]!;
  return groups.with(index, {...group, lines: change(group.lines)});
}

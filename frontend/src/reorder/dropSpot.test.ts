import {describe, expect, it} from 'vitest';
import {dropSpot} from './dropSpot';
import type {Slot} from './dropSpot';

/** Rows 10 high from the top of the page; `>` marks the dragged one. */
function page(rows: string): Slot[] {
  return rows.split(' ').map((row, i) => ({
    kind: row.includes('name') ? 'name' : row.includes('s') ? 'stanza' : 'line',
    held: row.startsWith('>'),
    top: i * 10,
    height: 10,
  }));
}

const at = (slots: Slot[], top: number) => dropSpot(slots, top, top + 10);

describe('dropSpot', () => {
  const lines = page('name line >line name line');

  it('stays until the edge passes the middle of the next row', () => {
    expect(at(lines, 20)).toEqual({stanza: 0, line: 1});
    expect(at(lines, 16)).toEqual({stanza: 0, line: 1});
    expect(at(lines, 14)).toEqual({stanza: 0, line: 0});
    expect(at(lines, 24)).toEqual({stanza: 0, line: 1});
    expect(at(lines, 26)).toEqual({stanza: 1, line: 0});
    expect(at(lines, 36)).toEqual({stanza: 1, line: 1});
  });

  it('keeps a line inside the first and last stanza', () => {
    expect(at(lines, -500)).toEqual({stanza: 0, line: 0});
    expect(at(lines, 500)).toEqual({stanza: 1, line: 1});
  });

  it('enters stanzas that have no lines', () => {
    expect(at(page('name >line name name line'), 16)).toEqual({
      stanza: 1,
      line: 0,
    });
  });

  it('does not flicker once the rows have moved', () => {
    expect(at(page('name line name >line line'), 26)).toEqual({
      stanza: 1,
      line: 0,
    });
  });

  it('places stanzas among stanzas', () => {
    const stanzas = page('s >s s s');
    expect(at(stanzas, 10)).toEqual({stanza: 1, line: null});
    expect(at(stanzas, 0)).toEqual({stanza: 0, line: null});
    expect(at(stanzas, 90)).toEqual({stanza: 3, line: null});
  });
});

import {describe, expect, it} from 'vitest';
import {parseStanzas, serializeStanzas} from '../analysis';
import {
  documentLine,
  duplicateLine,
  duplicateStanza,
  move,
  moveHeld,
  newStanza,
  pick,
  remove,
  rename,
  spotAt,
  toEdit,
} from './moves';
import type {Spot} from './moves';

const song = '[A]\na1\na2\n\nb1\n\n[C]\n[D]\n  d1  \nd2';

const documents = {
  song,
  'no headings': 'one\ntwo\n\nthree\n\none',
  'headings only': '[A]\n[B]\n\n[C]',
  'untidy blanks': '\n\n \n[A]\none\n\n\n \ntwo\n[B]\nthree\n\n',
  'one line': 'one',
  'one heading': '[A]',
  empty: '',
  blank: ' \n\n',
};

/** Every place in the document: each stanza, then its lines. */
function spotsIn(content: string): Spot[] {
  return parseStanzas(content).flatMap(({lines}, stanza) => [
    {stanza, line: null},
    ...lines.map((_, line) => ({stanza, line})),
  ]);
}

/** What must survive any move, in any order. */
function pieces(content: string) {
  return content
    .split('\n')
    .filter(line => line.trim() !== '')
    .toSorted();
}

function moved(content: string, from: Spot, to: Spot) {
  return toEdit({stanzas: move(parseStanzas(content), from, to), spot: to});
}

function lineAt(content: string, offset: number) {
  return content.slice(0, offset).split('\n').length - 1;
}

/** The text at the cursor's line. */
function under({content, selection}: ReturnType<typeof toEdit>) {
  return content.split('\n')[lineAt(content, selection.anchor)];
}

describe('spotAt and documentLine', () => {
  it.each(Object.entries(documents))('agree in %s', (_name, content) => {
    const stanzas = parseStanzas(content);
    for (const spot of spotsIn(content)) {
      const line = documentLine(stanzas, spot);
      const first =
        spot.line === null && stanzas[spot.stanza]!.heading === null;
      expect(spotAt(stanzas, line)).toEqual(first ? {...spot, line: 0} : spot);
    }
  });

  it('take the line above a blank, or the first one', () => {
    const stanzas = parseStanzas('\n\none\ntwo\n\n\n[A]\n\n');
    expect(spotAt(stanzas, 0)).toEqual({stanza: 0, line: 0});
    expect(spotAt(stanzas, 5)).toEqual({stanza: 0, line: 1});
    expect(spotAt(stanzas, 8)).toEqual({stanza: 1, line: null});
    expect(spotAt([], 0)).toBeNull();
  });
});

describe('pick', () => {
  const stanzas = parseStanzas(song);
  const walk = (from: Spot, by: 1 | -1) => {
    const path = [from];
    for (let i = 0; i < 10; i++) path.push(pick(stanzas, path.at(-1)!, by));
    return [
      ...new Set(path.map(({stanza, line}) => `${stanza}.${line ?? '*'}`)),
    ];
  };

  it('walks the lines both ways, past a stanza without any', () => {
    const all = ['0.0', '0.1', '1.0', '3.0', '3.1'];
    expect(walk({stanza: 0, line: 0}, 1)).toEqual(all);
    expect(walk({stanza: 3, line: 1}, -1)).toEqual(all.toReversed());
  });

  it('walks the stanzas, and stays put when no line is left', () => {
    expect(walk({stanza: 0, line: null}, 1)).toEqual([
      '0.*',
      '1.*',
      '2.*',
      '3.*',
    ]);
    const spot = {stanza: 0, line: 0};
    expect(pick(parseStanzas('one\n\n[A]'), spot, 1)).toEqual(spot);
  });
});

describe('move', () => {
  it('enters the next stanza first going down and last going up', () => {
    const from = {stanza: 0, line: 1};
    const down = moveHeld(parseStanzas(song), from, 1);
    expect(down).toEqual({stanza: 1, line: 0});
    expect(moved(song, from, down).content).toBe(
      '[A]\na1\n\na2\nb1\n\n[C]\n\n[D]\n  d1  \nd2',
    );

    const last = {stanza: 3, line: 0};
    const up = moveHeld(parseStanzas(song), last, -1);
    expect(moveHeld(move(parseStanzas(song), last, up), up, -1)).toEqual({
      stanza: 1,
      line: 1,
    });
    expect(moved(song, last, {stanza: 1, line: 1}).content).toBe(
      '[A]\na1\na2\n\nb1\n  d1  \n\n[C]\n\n[D]\nd2',
    );
  });

  it('keeps the heading of an emptied stanza and drops one without', () => {
    const headed = moved('[A]\na\n\n[B]\nb', spot(0, 0), spot(1, 0));
    expect(headed.content).toBe('[A]\n\n[B]\na\nb');
    const plain = moved('a\n\n[B]\nb', spot(0, 0), spot(1, 1));
    expect(plain.content).toBe('[B]\nb\na');
    expect(under(plain)).toBe('a');
  });

  it('can bring a held line back into the stanza it emptied', () => {
    const stanzas = parseStanzas('a\n\nb');
    const down = moveHeld(stanzas, spot(0, 0), 1);
    const back = moveHeld(move(stanzas, spot(0, 0), down), down, -1);
    expect(back).toEqual(spot(0, 0));
    expect(moved('a\n\nb', spot(0, 0), back).content).toBe('a\n\nb');
  });

  it.each(Object.entries(documents))(
    'holds the same line all the way through %s, losing nothing',
    (_name, content) => {
      const stanzas = parseStanzas(content);
      for (const from of spotsIn(content)) {
        for (const by of [1, -1] as const) {
          let to = from;
          for (let i = 0; i < 20; i++) {
            const next = move(stanzas, from, to);
            const edit = toEdit({stanzas: next, spot: to});
            expect(pieces(edit.content)).toEqual(pieces(content));
            expect(serializeStanzas(parseStanzas(edit.content))).toBe(
              edit.content,
            );
            expect(under(edit)).toBe(
              content.split('\n')[documentLine(stanzas, from)],
            );
            to = moveHeld(next, to, by);
          }
          const {stanza, line} = to;
          const end = by > 0 ? stanzas.length - 1 : 0;
          expect(stanza).toBe(end);
          expect(line === null).toBe(from.line === null);
        }
      }
    },
  );
});

describe('remove', () => {
  const after = (content: string, at: Spot) => {
    const edit = toEdit(remove(parseStanzas(content), at));
    return [edit.content, under(edit)];
  };

  it('selects the next line, then the one before, then the stanza', () => {
    expect(after('[A]\na\nb', spot(0, 0))).toEqual(['[A]\nb', 'b']);
    expect(after('[A]\na\nb', spot(0, 1))).toEqual(['[A]\na', 'a']);
    expect(after('[A]\na', spot(0, 0))).toEqual(['[A]', '[A]']);
  });

  it('goes to a neighbour when the stanza goes', () => {
    expect(after('a\n\nb\nc', spot(0, 0))).toEqual(['b\nc', 'b']);
    expect(after('b\nc\n\na', spot(1, 0))).toEqual(['b\nc', 'c']);
    expect(after('a\n\n[B]\nb', spot(1, null))).toEqual(['a', 'a']);
    expect(after('a', spot(0, 0))).toEqual(['', '']);
    expect(after('[A]\na', spot(0, null))).toEqual(['', '']);
  });

  it.each(Object.entries(documents))(
    'takes only what was asked from %s',
    (_name, content) => {
      const stanzas = parseStanzas(content);
      for (const at of spotsIn(content)) {
        const {heading, lines} = stanzas[at.stanza]!;
        const gone =
          at.line === null
            ? [...(heading === null ? [] : [`[${heading}]`]), ...lines]
            : [lines[at.line]!];
        const [left] = after(content, at);
        expect([...pieces(left!), ...gone].toSorted()).toEqual(pieces(content));
      }
    },
  );
});

describe('duplicateLine', () => {
  it('selects the copy, directly after the line', () => {
    const edit = toEdit(duplicateLine(parseStanzas(song), 0, 0));
    expect(edit.content.startsWith('[A]\na1\na1\na2\n\n')).toBe(true);
    expect(lineAt(edit.content, edit.selection.anchor)).toBe(2);
  });
});

describe('rename', () => {
  const named = (content: string, stanza: number, name: string) =>
    toEdit(rename(parseStanzas(content), stanza, name));

  it('changes, adds and removes a heading', () => {
    expect(named('[A]\na', 0, ' Bridge ').content).toBe('[Bridge]\na');
    expect(named('a', 0, 'A').content).toBe('[A]\na');
    expect(named('[A]\na', 0, '  ').content).toBe('a');
    expect(named('[A]\n\n[B]\nb', 0, '')).toEqual({
      content: '[B]\nb',
      selection: {anchor: 0},
    });
    expect(named('[A]', 0, '')).toEqual({
      content: '',
      selection: {anchor: 0},
    });
  });

  it('cannot turn the heading into a lyric', () => {
    expect(named('[A]\na', 0, '[B]\n]c').content).toBe('[Bc]\na');
  });
});

describe('duplicateStanza', () => {
  it('copies the stanza around any of its lines', () => {
    for (const line of [0, 1, 2, 3]) {
      const edit = duplicateStanza('[A]\n a\nb\n\nc', line);
      expect(edit.content).toBe('[A]\n a\nb\n\n[A]\n a\nb\n\nc');
      expect(lineAt(edit.content, edit.selection.anchor)).toBe(4);
    }
  });

  it('leaves the blank lines elsewhere alone', () => {
    expect(duplicateStanza('\n\na\n[B]\n\n\nc\n', 2).content).toBe(
      '\n\na\n\na\n\n[B]\n\n\nc\n',
    );
    expect(duplicateStanza('a\n\n', 2).content).toBe('a\n\na\n\n');
  });

  it('does nothing without a stanza', () => {
    expect(duplicateStanza('\n', 1).content).toBe('\n');
  });
});

describe('newStanza', () => {
  it('goes after the stanza, with its name selected', () => {
    const {content, selection} = newStanza('a\nb\n\n\nc', 0);
    expect(content).toBe('a\nb\n\n[New stanza]\n\n\nc');
    expect(content.slice(selection.anchor, selection.head)).toBe('New stanza');
  });

  it('starts an empty document', () => {
    expect(newStanza('', 0, 'Verse').content).toBe('[Verse]');
    expect(newStanza(' \n', 1, 'Verse').content).toBe('[Verse]');
  });
});

function spot(stanza: number, line: number | null): Spot {
  return {stanza, line};
}

import {describe, expect, it} from 'vitest';
import {parseStanzas, serializeStanzas} from '.';

describe('parseStanzas', () => {
  it('splits on blank lines and headings', () => {
    const content =
      '\n[Verse]\n one\ntwo \n  [Chorus]\t\n\n \nthree\n[a [b]]\n[]\n[End]';
    expect(parseStanzas(content)).toEqual([
      {heading: 'Verse', lines: [' one', 'two '], from: 1},
      {heading: 'Chorus', lines: [], from: 4},
      {heading: null, lines: ['three', '[a [b]]', '[]'], from: 7},
      {heading: 'End', lines: [], from: 10},
    ]);
  });

  it('finds nothing in blank text', () => {
    expect(parseStanzas(' \n\n')).toEqual([]);
  });
});

describe('serializeStanzas', () => {
  it.each(['', 'one', '[A]\none\ntwo\n\n[B]\n\n  three  \nfour'])(
    'returns tidy text unchanged: %j',
    content => {
      expect(serializeStanzas(parseStanzas(content))).toBe(content);
    },
  );

  it('collapses blank runs and separates headings, keeping every stanza', () => {
    const messy = '\n\none\n\n \n\ntwo\n[C]\nthree\n\n';
    const tidy = serializeStanzas(parseStanzas(messy));
    expect(tidy).toBe('one\n\ntwo\n\n[C]\nthree');
    const texts = (content: string) =>
      parseStanzas(content).map(({heading, lines}) => ({heading, lines}));
    expect(texts(tidy)).toEqual(texts(messy));
  });

  it('writes nothing for a stanza left without lines or heading', () => {
    const empty = {heading: null, lines: [], from: 0};
    const full = {heading: null, lines: ['one'], from: 1};
    expect(serializeStanzas([empty, full, empty])).toBe('one');
  });
});

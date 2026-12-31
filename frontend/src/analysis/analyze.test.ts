import {describe, expect, it} from 'vitest';
import {analyze, pronounce} from '.';
import type {Pronunciation} from '.';
import {dictionary, fullLexicon} from './testdata/lexicon';

function partialLexicon(...words: string[]) {
  const answers = new Map<string, Pronunciation>();
  const learn = (word: string) =>
    answers.set(word, pronounce(word, dictionary));
  words.forEach(learn);
  return {get: (word: string) => answers.get(word), learn};
}

describe('analyze', () => {
  it('counts nothing on headings and blank lines, and keeps them unrhymed', () => {
    const [heading, , , blank] = analyze(
      '[Love]\nlove\nabove\n\nlove',
      fullLexicon(),
    );
    const nothing = {words: [], syllables: 0, approximate: false, rhyme: null};
    expect(heading).toEqual({kind: 'heading', ...nothing});
    expect(blank).toEqual({kind: 'blank', ...nothing});
  });

  it('starts letters and colours again at each blank line and heading', () => {
    const rhymes = (content: string) =>
      analyze(content, fullLexicon()).map(line => line.rhyme);
    const [a, b] = [
      {letter: 'A', color: 1},
      {letter: 'B', color: 2},
    ];
    for (const gap of ['', '[Chorus]']) {
      const lines = ['love', 'moon', 'above', 'tune', gap, 'door', 'shore'];
      expect(rhymes(lines.join('\n'))).toEqual([a, b, a, b, null, a, a]);
    }
    expect(rhymes('love\n\nabove')).toEqual([null, null, null]);
    // A line with no words is still part of its stanza.
    expect(rhymes('love\n...\nabove')).toEqual([a, null, a]);
  });

  it('marks a line with an unknown word as approximate', () => {
    const [line] = analyze('love 12345', fullLexicon());
    expect(line).toMatchObject({syllables: 1, approximate: true});
    expect(line!.words[1]).toMatchObject({
      from: 5,
      to: 10,
      text: '12345',
      syllables: null,
      source: 'unknown',
    });
  });

  it('continues with AA after Z and cycles six colours', () => {
    const words = Array.from({length: 28}, (_, i) => 'xz'.repeat(i + 1));
    const rhymes = analyze(
      words.flatMap(word => [word, word]).join('\n'),
      fullLexicon(),
    ).map(line => line.rhyme);
    expect(rhymes[10]).toEqual({letter: 'F', color: 6});
    expect(rhymes[12]).toEqual({letter: 'G', color: 1});
    expect(rhymes[50]).toEqual({letter: 'Z', color: 2});
    expect(rhymes[52]).toEqual({letter: 'AA', color: 3});
    expect(rhymes[54]).toEqual({letter: 'AB', color: 4});
  });

  it('draws nothing for a missing word until the lexicon learns it', () => {
    const lexicon = partialLexicon('my', 'love');
    const content = 'my love\nmy love above';
    const [first, second] = analyze(content, lexicon);
    expect(first).toMatchObject({syllables: 2, rhyme: null});
    expect(second).toMatchObject({
      syllables: 0,
      approximate: false,
      rhyme: null,
    });
    expect(second!.words.map(word => word.syllables)).toEqual([1, 1, null]);
    expect(second!.words[2]).toMatchObject({beats: [], alliterates: false});

    lexicon.learn('above');
    const [, learned] = analyze(content, lexicon);
    expect(learned).toMatchObject({
      syllables: 4,
      rhyme: {letter: 'A', color: 1},
    });
    expect(learned!.words[2]!.beats).toHaveLength(2);
  });

  it('looks up only the changed line on an edit', () => {
    const lexicon = fullLexicon();
    const before = analyze('my love\nthe moon\nmy love', lexicon);
    expect(lexicon.asked).toEqual(['my', 'love', 'the', 'moon']);
    expect(before[2]!.words).toBe(before[0]!.words);

    lexicon.asked.length = 0;
    const after = analyze('my love\nthe tune\nmy love', lexicon);
    expect(lexicon.asked).toEqual(['the', 'tune']);
    expect(after[0]!.words).toBe(before[0]!.words);
  });

  it('starts over with another lexicon', () => {
    analyze('my love', fullLexicon());
    const other = fullLexicon();
    analyze('my love', other);
    expect(other.asked).toEqual(['my', 'love']);
  });
});

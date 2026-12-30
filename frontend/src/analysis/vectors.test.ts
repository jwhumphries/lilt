import {describe, expect, it} from 'vitest';
import {analyze, normalize, pronounce} from '.';
import {dictionary, fullLexicon} from './testdata/lexicon';
import vectors from './testdata/vectors.json';

// The Dagger test container holds only frontend/, so the comparison runs
// where the whole repository is present, such as the dev stack.
const [reference] = Object.values(
  import.meta.glob('../../../docs/reference/vectors.json', {
    eager: true,
    import: 'default',
  }),
);

describe('reference vectors', () => {
  it.runIf(reference)('are the ones in docs/reference', () => {
    expect(vectors).toEqual(reference);
  });

  it.each(vectors.words)('word $word', ({word, source, syllables, phones}) => {
    const said = pronounce(normalize(word), dictionary);
    expect({
      source: said.source,
      syllables: said.syllables,
      phones: said.phones[0]?.join(' ') ?? '',
    }).toEqual({source, syllables, phones});
  });

  it.each(vectors.lines)('line "$text"', expected => {
    const [line] = analyze(expected.text, fullLexicon());
    const {words, syllables} = line!;
    const beats = words.flatMap(word => word.beats);
    expect({
      words: words.map(word => normalize(word.text)),
      syllables,
      iambic: beats
        .map(beat => (beat.strong ? 'S' : 'w') + (beat.flagged ? '!' : ''))
        .join(' '),
      alliteration: words
        .filter(word => word.alliterates)
        .map(word => normalize(word.text)),
    }).toEqual({
      words: expected.words,
      syllables: expected.syllables,
      iambic: expected.iambic,
      alliteration: expected.alliteration,
    });
  });

  it.each(vectors.schemes)('scheme $letters', ({lines, letters}) => {
    const found = analyze(lines.join('\n'), fullLexicon());
    expect(found.map(line => line.rhyme?.letter ?? '-').join('')).toBe(letters);
  });
});

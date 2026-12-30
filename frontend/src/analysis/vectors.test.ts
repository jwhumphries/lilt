import {describe, expect, it} from 'vitest';
import {analyze, normalize, parseStanzas, pronounce} from '.';
import {dictionary, fullLexicon} from './testdata/lexicon';
import counts from './testdata/counts.json';
import vectors from './testdata/vectors.json';

// The Dagger test container holds only frontend/, so the comparisons run
// where the whole repository is present, such as the dev stack.
const references = import.meta.glob('../../../docs/reference/*.json', {
  eager: true,
  import: 'default',
});

describe('reference vectors', () => {
  it.runIf(Object.keys(references).length > 0)(
    'are the ones in docs/reference',
    () => {
      const copies = {'vectors.json': vectors, 'counts.json': counts};
      for (const [name, copy] of Object.entries(copies)) {
        expect(references[`../../../docs/reference/${name}`]).toEqual(copy);
      }
    },
  );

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

  it.each(counts)('counts: $name', ({content, words, lines}) => {
    // SPEC.md section 5 converts line ends before text reaches the analysis.
    const loaded = content.replace(/\r\n?/g, '\n');
    const lyrics = analyze(loaded, fullLexicon()).filter(
      line => line.kind === 'lyric',
    );
    const stanzas = parseStanzas(loaded);
    expect({
      words: lyrics.reduce((sum, line) => sum + line.words.length, 0),
      lines: lyrics.length,
    }).toEqual({words, lines});
    expect(stanzas.flatMap(stanza => stanza.lines)).toHaveLength(lines);
  });
});

import {describe, expect, it} from 'vitest';
import {normalize, tokenize, wordsIn} from '.';

describe('tokenize', () => {
  it('gives UTF-16 offsets that slice back to each token', () => {
    const line = '  “’Cause 🎵 heart-broken, lovin’ Café—24!”';
    const tokens = tokenize(line);
    expect(tokens.map(({text}) => text)).toEqual([
      '’Cause',
      'heart',
      'broken',
      'lovin’',
      'Café',
      '24',
    ]);
    expect(tokens.map(({from, to}) => line.slice(from, to))).toEqual(
      tokens.map(({text}) => text),
    );
    expect(tokens[1]).toEqual({from: 13, to: 18, text: 'heart'});
  });

  it('keeps decomposed accents in the word', () => {
    const text = 're\u0301sume\u0301';
    expect(tokenize(`my ${text} \u2764\ufe0f`)).toEqual([
      {from: 0, to: 2, text: 'my'},
      {from: 3, to: 11, text},
    ]);
    expect(normalize(text)).toBe('resume');
  });
});

it('normalizes apostrophes, case and accents', () => {
  expect(normalize('‘CAFÉ’')).toBe("'cafe'");
});

it('lists the distinct words of lyric lines', () => {
  expect(wordsIn('[Chorus]\nLove, my love\n\nMY café')).toEqual([
    'love',
    'my',
    'cafe',
  ]);
});

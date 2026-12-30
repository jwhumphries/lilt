import {describe, expect, it} from 'vitest';
import {guess, parseDictionary, pronounce} from '.';
import {dictionary} from './testdata/lexicon';

describe('parseDictionary', () => {
  it('reads every word and alternate of the shipped file', () => {
    expect(dictionary.size).toBe(126_052);
    const alternates = [...dictionary.values()].reduce(
      (sum, all) => sum + all.length - 1,
      0,
    );
    expect(alternates).toBe(9_114);
  });

  it('joins alternates and drops comments', () => {
    const parsed = parseDictionary(
      'live L AY1 V\nlive(2) L IH1 V\naalto AA1 L T OW2 # name, finnish\n',
    );
    expect([...parsed]).toEqual([
      ['live', ['L AY1 V', 'L IH1 V']],
      ['aalto', ['AA1 L T OW2']],
    ]);
  });
});

describe('pronounce', () => {
  it.each([
    ['0', 'Z IH1 R OW0'],
    ['1100', 'IH0 L EH1 V AH0 N HH AH1 N D R AH0 D'],
    ['2000', 'T UW1 TH AW1 Z AH0 N D'],
  ])('spells out %s', (word, phones) => {
    const said = pronounce(word, dictionary);
    expect(said.phones.map(p => p.join(' '))).toEqual([phones]);
  });

  it('keeps every pronunciation', () => {
    expect(pronounce('live', dictionary).phones).toHaveLength(2);
  });

  it.each([
    ["tryin'", 'T R AY1 IH0 N'],
    ['wishes', 'W IH1 SH IH0 Z'],
    ['stopped', 'S T AA1 P T'],
    ['tried', 'T R AY1 D'],
  ])('adds the suffix of %s to its stem', (word, phones) => {
    const small = parseDictionary(
      'trying T R AY1 IH0 NG\nwish W IH1 SH\nstop S T AA1 P\ntry T R AY1\n',
    );
    const said = pronounce(word, small);
    expect(said.source).toBe('derived');
    expect(said.phones.map(p => p.join(' '))).toEqual([phones]);
  });

  it('guesses numbers from their spelling without a dictionary', () => {
    expect(guess('24')).toEqual({source: 'guess', phones: [], syllables: 3});
    expect(pronounce('24', new Map())).toEqual(guess('24'));
  });
});

import {describe, expect, it} from 'vitest';
import {beatDots} from './marks';

describe('beatDots', () => {
  it('centres one dot per syllable', () => {
    const dots = beatDots([
      {strong: false, flagged: false},
      {strong: true, flagged: true},
    ]);
    expect(dots.match(/\* [\d.]+\) 50%, var\([\w-]+\)/g)).toEqual([
      '* 0.25) 50%, var(--weak)',
      '* 0.75) 50%, var(--flagged-strong)',
    ]);
  });
});

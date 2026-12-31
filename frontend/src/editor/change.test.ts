import {describe, expect, it} from 'vitest';
import {smallestChange} from './change';

describe('smallestChange', () => {
  it.each([
    ['one\ntwo\nthree', 'one\n2\nthree', {from: 4, to: 7, insert: '2'}],
    ['aaa', 'aa', {from: 2, to: 3, insert: ''}],
    ['aa', 'aaa', {from: 2, to: 2, insert: 'a'}],
    ['same', 'same', {from: 4, to: 4, insert: ''}],
    ['', 'new', {from: 0, to: 0, insert: 'new'}],
    // These emoji share their first or their last half.
    ['x🌙y', 'x🌚y', {from: 1, to: 3, insert: '🌚'}],
    ['x🌙y', 'x👙y', {from: 1, to: 3, insert: '👙'}],
  ])('turns %j into %j', (before, after, change) => {
    expect(smallestChange(before, after)).toEqual(change);
    const {from, to, insert} = change;
    expect(before.slice(0, from) + insert + before.slice(to)).toBe(after);
  });
});

import {expect, it} from 'vitest';
import {dayText, daysAgoText, lastDays, size} from './format';

it.each([
  [0, '0 KB'],
  [1, '1 KB'],
  [38_400, '38 KB'],
  [999_600, '1 MB'],
  [4_120_000, '4.1 MB'],
  [700_000_000, '700 MB'],
  [5_000_000_000, '5 GB'],
])('writes %d bytes as %s', (bytes, text) => {
  expect(size(bytes)).toBe(text);
});

it('writes days', () => {
  expect(dayText('2026-12-31', '2027-01-01')).toBe('31 Dec 2026');
  expect(dayText('2027-01-02', '2027-01-09')).toBe('2 Jan');
  const texts = ['2027-01-09', '2027-01-08', '2027-01-06', '2026-11-01'];
  expect(texts.map(day => daysAgoText(day, '2027-01-09'))).toEqual([
    'Today',
    'Yesterday',
    '3 days ago',
    '1 Nov 2026',
  ]);
  const days = lastDays('2027-01-09');
  expect([days.length, days[0], days[29]]).toEqual([
    30,
    '2026-12-11',
    '2027-01-09',
  ]);
});

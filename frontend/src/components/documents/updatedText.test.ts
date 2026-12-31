import {expect, it} from 'vitest';
import {updatedText} from './updatedText';

const now = new Date(2026, 11, 30, 14, 0);

it.each([
  [new Date(2026, 11, 30, 14, 0, 20), 'Just now'],
  [new Date(2026, 11, 30, 13, 59, 30), 'Just now'],
  [new Date(2026, 11, 30, 13, 55), '5 min ago'],
  [new Date(2026, 11, 30, 13, 0), '1 hour ago'],
  [new Date(2026, 11, 30, 0, 0), '14 hours ago'],
  [new Date(2026, 11, 29, 23, 59), 'Yesterday'],
  [new Date(2026, 11, 28, 23, 59), '28 Dec'],
  [new Date(2025, 11, 2), '2 Dec 2025'],
])('says when %s was', (date, text) => {
  expect(updatedText(date.toISOString(), now)).toBe(text);
});

it('says how long ago just after midnight', () => {
  const midnight = new Date(2026, 11, 30, 0, 10);
  const before = new Date(2026, 11, 29, 23, 50);
  expect(updatedText(before.toISOString(), midnight)).toBe('20 min ago');
});

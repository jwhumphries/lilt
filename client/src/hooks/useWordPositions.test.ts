import {
  measureWordPositions,
  measureLineGroupedPositions,
} from './useWordPositions';

// jsdom doesn't implement Range.getBoundingClientRect — polyfill it
const originalGetBoundingClientRect = Range.prototype.getBoundingClientRect;
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    toJSON: () => '',
  });
});
afterAll(() => {
  Range.prototype.getBoundingClientRect = originalGetBoundingClientRect;
});

test('measureWordPositions returns empty array for empty text', () => {
  const div = document.createElement('div');
  div.textContent = '';
  document.body.appendChild(div);
  const result = measureWordPositions(div);
  expect(result).toEqual([]);
  document.body.removeChild(div);
});

test('measureWordPositions returns positions for each word', () => {
  const div = document.createElement('div');
  div.textContent = 'hello world';
  document.body.appendChild(div);
  const result = measureWordPositions(div);
  expect(result).toHaveLength(2);
  expect(result[0].word).toBe('hello');
  expect(result[1].word).toBe('world');
  expect(result[0]).toHaveProperty('left');
  expect(result[0]).toHaveProperty('top');
  expect(result[0]).toHaveProperty('width');
  expect(result[0]).toHaveProperty('height');
  document.body.removeChild(div);
});

describe('measureLineGroupedPositions', () => {
  test('returns empty array for empty text', () => {
    const el = document.createElement('div');
    el.textContent = '';
    expect(measureLineGroupedPositions(el)).toEqual([]);
  });

  test('groups single line', () => {
    const el = document.createElement('div');
    el.textContent = 'hello world';
    const groups = measureLineGroupedPositions(el);
    expect(groups).toHaveLength(1);
    expect(groups[0].words).toHaveLength(2);
    expect(groups[0].words[0].word).toBe('hello');
    expect(groups[0].words[1].word).toBe('world');
  });

  test('groups multiple lines separated by newlines', () => {
    const el = document.createElement('div');
    el.textContent = 'line one\nline two';
    const groups = measureLineGroupedPositions(el);
    expect(groups).toHaveLength(2);
    expect(groups[0].words).toHaveLength(2);
    expect(groups[1].words).toHaveLength(2);
    expect(groups[0].words[0].word).toBe('line');
    expect(groups[1].words[0].word).toBe('line');
  });

  test('handles blank lines (stanza breaks)', () => {
    const el = document.createElement('div');
    el.textContent = 'first\n\nsecond';
    const groups = measureLineGroupedPositions(el);
    expect(groups).toHaveLength(3);
    expect(groups[0].words).toHaveLength(1);
    expect(groups[1].words).toHaveLength(0); // blank line
    expect(groups[2].words).toHaveLength(1);
  });

  test('each group has lineIndex', () => {
    const el = document.createElement('div');
    el.textContent = 'a\nb\nc';
    const groups = measureLineGroupedPositions(el);
    expect(groups.map(g => g.lineIndex)).toEqual([0, 1, 2]);
  });
});

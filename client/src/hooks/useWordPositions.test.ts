import {measureWordPositions} from './useWordPositions';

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

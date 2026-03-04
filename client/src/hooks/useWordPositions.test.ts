import {measureWordPositions} from './useWordPositions';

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

import {useState, useCallback, useRef} from 'react';

export interface WordPosition {
  word: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function measureWordPositions(element: HTMLElement): WordPosition[] {
  const textNode = element.firstChild;
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return [];

  const text = textNode.textContent ?? '';
  const words = text.split(/(\s+)/);
  const positions: WordPosition[] = [];
  let charOffset = 0;

  const range = document.createRange();
  for (const segment of words) {
    if (/^\s+$/.test(segment) || segment === '') {
      charOffset += segment.length;
      continue;
    }
    range.setStart(textNode, charOffset);
    range.setEnd(textNode, charOffset + segment.length);
    if (typeof range.getBoundingClientRect !== 'function') {
      charOffset += segment.length;
      continue;
    }
    const rect = range.getBoundingClientRect();
    const parentRect = (
      element.offsetParent ?? element
    ).getBoundingClientRect();
    positions.push({
      word: segment,
      left: rect.left - parentRect.left,
      top: rect.top - parentRect.top,
      width: rect.width,
      height: rect.height,
    });
    charOffset += segment.length;
  }

  return positions;
}

export interface LineGroup {
  lineIndex: number;
  words: WordPosition[];
}

export function measureLineGroupedPositions(
  element: HTMLElement,
): LineGroup[] {
  const textNode = element.firstChild;
  if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return [];

  const text = textNode.textContent ?? '';
  if (text === '') return [];

  const lines = text.split('\n');
  const groups: LineGroup[] = [];
  let charOffset = 0;

  const range = document.createRange();
  const parentRect = (
    element.offsetParent ?? element
  ).getBoundingClientRect();

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const lineText = lines[lineIndex];
    const words: WordPosition[] = [];

    if (lineText.length > 0) {
      const segments = lineText.split(/(\s+)/);
      for (const segment of segments) {
        if (/^\s+$/.test(segment) || segment === '') {
          charOffset += segment.length;
          continue;
        }
        range.setStart(textNode, charOffset);
        range.setEnd(textNode, charOffset + segment.length);
        if (typeof range.getBoundingClientRect === 'function') {
          const rect = range.getBoundingClientRect();
          words.push({
            word: segment,
            left: rect.left - parentRect.left,
            top: rect.top - parentRect.top,
            width: rect.width,
            height: rect.height,
          });
        }
        charOffset += segment.length;
      }
    }

    groups.push({lineIndex, words});
    charOffset += 1; // skip the \n
  }

  return groups;
}

export function useLineGroupedPositions() {
  const [groups, setGroups] = useState<LineGroup[]>([]);
  const rafRef = useRef<number>(0);

  const measure = useCallback((element: HTMLElement | null) => {
    cancelAnimationFrame(rafRef.current);
    if (!element) {
      setGroups([]);
      return;
    }
    rafRef.current = requestAnimationFrame(() => {
      setGroups(measureLineGroupedPositions(element));
    });
  }, []);

  return {groups, measure};
}

export function useWordPositions() {
  const [positions, setPositions] = useState<WordPosition[]>([]);
  const rafRef = useRef<number>(0);

  const measure = useCallback((element: HTMLElement | null) => {
    cancelAnimationFrame(rafRef.current);
    if (!element) {
      setPositions([]);
      return;
    }
    rafRef.current = requestAnimationFrame(() => {
      setPositions(measureWordPositions(element));
    });
  }, []);

  return {positions, measure};
}

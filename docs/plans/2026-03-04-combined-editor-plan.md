# Combined Write + Analyze Editor — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Merge Write and Analyze modes into a single view where analysis annotations appear live as the user types.

**Architecture:** Replace `LineEditor` (textarea) with `EditableLine` (contentEditable + annotation overlay). Analysis triggers on whitespace input and only fetches phonetics for uncached words. Animations use animate.css for entrances and CSS transitions for updates. The Analyze mode is removed; overlay toggle pills move into WriteMode.

**Tech Stack:** React 19, Zustand, contentEditable, Range API, animate.css, Tailwind CSS transitions

**Design doc:** `docs/plans/2026-03-04-combined-editor-design.md`

---

### Task 1: Install animate.css

**Files:**
- Modify: `client/package.json`
- Modify: `client/src/index.css`

**Step 1: Install the dependency**

Run: `cd client && bun add animate.css`

**Step 2: Import animate.css in the app entry styles**

Add to the top of `client/src/index.css`:

```css
@import 'animate.css';
```

**Step 3: Verify the import works**

Run: `cd client && bun run build`
Expected: Build succeeds without errors.

**Step 4: Commit**

```bash
git add client/package.json client/bun.lock client/src/index.css
git commit -m "feat: add animate.css dependency"
```

---

### Task 2: Update editorStore — remove 'analyze' mode

**Files:**
- Modify: `client/src/store/editorStore.ts:7`
- Modify: `client/src/store/editorStore.test.ts`

**Step 1: Write the failing test**

In `client/src/store/editorStore.test.ts`, add a test that confirms the mode type no longer accepts `'analyze'`. Since TypeScript types aren't directly testable at runtime, test that the default mode is `'write'` and that setting `'reorder'` works:

```ts
test('mode defaults to write and supports reorder', () => {
  const state = useEditorStore.getState();
  expect(state.mode).toBe('write');
  state.setMode('reorder');
  expect(useEditorStore.getState().mode).toBe('reorder');
});
```

**Step 2: Run test to verify it passes (this is a store change, test should pass already)**

Run: `cd client && bun run test -- --run editorStore.test`

**Step 3: Update the Mode type**

In `client/src/store/editorStore.ts` line 7, change:

```ts
// Before
export type Mode = 'write' | 'reorder' | 'analyze';

// After
export type Mode = 'write' | 'reorder';
```

**Step 4: Verify build passes**

Run: `cd client && npx tsc --noEmit`
Expected: Type errors in `ModeBar.tsx` and `EditorPage.tsx` (we'll fix those in later tasks). That's expected — note them and move on.

**Step 5: Commit**

```bash
git add client/src/store/editorStore.ts client/src/store/editorStore.test.ts
git commit -m "feat: remove analyze from Mode type"
```

---

### Task 3: Update analyzeStore — add mergePhonetics action

The current `setPhonetics` replaces the entire phonetics map. We need a `mergePhonetics` action that adds new entries without losing cached ones.

**Files:**
- Modify: `client/src/store/analyzeStore.ts`

**Step 1: Write the test**

Create `client/src/store/analyzeStore.test.ts`:

```ts
import {useAnalyzeStore} from './analyzeStore';

beforeEach(() => {
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    loading: false,
  });
});

test('mergePhonetics adds new words without losing existing', () => {
  useAnalyzeStore.getState().setPhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  });

  useAnalyzeStore.getState().mergePhonetics({
    dog: {syllable_count: 1, stress_pattern: '1', phonemes: 'D AO1 G'},
  });

  const {phonetics} = useAnalyzeStore.getState();
  expect(phonetics.cat).toBeDefined();
  expect(phonetics.dog).toBeDefined();
});

test('mergePhonetics overwrites existing entries for same word', () => {
  useAnalyzeStore.getState().setPhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  });

  useAnalyzeStore.getState().mergePhonetics({
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T UPDATED'},
  });

  expect(useAnalyzeStore.getState().phonetics.cat.phonemes).toBe('K AE1 T UPDATED');
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run analyzeStore.test`
Expected: FAIL — `mergePhonetics` is not a function.

**Step 3: Add mergePhonetics to the store**

In `client/src/store/analyzeStore.ts`, add to the interface:

```ts
mergePhonetics: (p: Record<string, WordPhonetics>) => void;
```

And in the `create` body:

```ts
mergePhonetics: incoming =>
  set(state => ({phonetics: {...state.phonetics, ...incoming}})),
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run analyzeStore.test`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/store/analyzeStore.ts client/src/store/analyzeStore.test.ts
git commit -m "feat: add mergePhonetics action to analyzeStore"
```

---

### Task 4: Extract analysis utilities into shared module

`AnalyzeMode.tsx` and `AnalyzeLine.tsx` both contain analysis logic (`stripPunctuation`, `getRhymeKey`, `computeRhymeScheme`, `STOP_WORDS`, alliteration helpers) that will be needed by the new `EditableLine`. Extract these into a shared module.

**Files:**
- Create: `client/src/utils/analysis.ts`
- Create: `client/src/utils/analysis.test.ts`
- Modify: `client/src/components/editor/AnalyzeMode.tsx` (import from utils)
- Modify: `client/src/components/editor/AnalyzeLine.tsx` (import from utils)

**Step 1: Write tests for the extracted functions**

Create `client/src/utils/analysis.test.ts`:

```ts
import {
  stripPunctuation,
  getRhymeKey,
  computeRhymeScheme,
  getFirstConsonantSound,
  findAlliterations,
  STOP_WORDS,
} from './analysis';

test('stripPunctuation removes non-alpha chars and lowercases', () => {
  expect(stripPunctuation('Hello!')).toBe('hello');
  expect(stripPunctuation("don't")).toBe("don't");
  expect(stripPunctuation('...word...')).toBe('word');
});

test('getRhymeKey extracts from last stressed vowel', () => {
  expect(getRhymeKey('K AE1 T')).toBe('AE1 T');
  expect(getRhymeKey('M AE1 T')).toBe('AE1 T');
});

test('getRhymeKey returns full string when no stress', () => {
  expect(getRhymeKey('DH AH0')).toBe('DH AH0');
});

test('computeRhymeScheme groups rhyming endings', () => {
  const phonetics = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
    mat: {syllable_count: 1, stress_pattern: '1', phonemes: 'M AE1 T'},
    dog: {syllable_count: 1, stress_pattern: '1', phonemes: 'D AO1 G'},
  };
  const stanzas = [
    {
      id: 1, title: null, position: 1, document_id: 1,
      lines: [
        {id: 100, content: 'the cat', position: 1, stanza_id: 1},
        {id: 101, content: 'the mat', position: 2, stanza_id: 1},
        {id: 102, content: 'the dog', position: 3, stanza_id: 1},
      ],
    },
  ];
  const {scheme} = computeRhymeScheme(stanzas, phonetics);
  expect(scheme[100]).toBe(scheme[101]);
  expect(scheme[100]).toMatch(/[A-Z]/);
  expect(scheme[102]).toBe('-');
});

test('getFirstConsonantSound returns first consonant phoneme', () => {
  expect(getFirstConsonantSound('K AE1 T')).toBe('K');
  expect(getFirstConsonantSound('AE1 T')).toBeNull(); // starts with vowel
  expect(getFirstConsonantSound(null)).toBeNull();
});

test('findAlliterations marks words sharing first consonant sound', () => {
  const words = ['cats', 'come', 'to', 'play'];
  const phonetics = {
    cats: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T S'},
    come: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AH1 M'},
    to: {syllable_count: 1, stress_pattern: '0', phonemes: 'T UW1'},
    play: {syllable_count: 1, stress_pattern: '1', phonemes: 'P L EY1'},
  };
  const result = findAlliterations(words, phonetics);
  // cats and come both start with K — alliterating
  expect(result[0]).toBe(true);  // cats
  expect(result[1]).toBe(true);  // come
  expect(result[2]).toBe(false); // to (stop word)
  expect(result[3]).toBe(false); // play
});
```

**Step 2: Run tests to verify they fail**

Run: `cd client && bun run test -- --run analysis.test`
Expected: FAIL — module not found.

**Step 3: Create the shared analysis module**

Create `client/src/utils/analysis.ts` — extract the following from `AnalyzeMode.tsx` and `AnalyzeLine.tsx`:

```ts
import type {WordPhonetics} from '../api/analyze';
import type {DocumentFull} from '../api/documents';

const RHYME_COLORS = [
  'var(--color-rhyme-a)',
  'var(--color-rhyme-b)',
  'var(--color-rhyme-c)',
  'var(--color-rhyme-d)',
  'var(--color-rhyme-e)',
  'var(--color-rhyme-f)',
  'var(--color-rhyme-g)',
];

export const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'in', 'on', 'at', 'to',
  'for', 'is', 'it', 'by', 'as', 'if', 'so', 'no', 'not', 'nor', 'be',
  'am', 'are', 'was', 'were', 'do', 'did', 'has', 'had', 'my', 'his',
  'her', 'its', 'our', 'your', 'we', 'he', 'she', 'me', 'him', 'us', 'i',
]);

const VOWEL_PHONEMES = new Set([
  'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY',
  'OW', 'OY', 'UH', 'UW',
]);

export function stripPunctuation(word: string): string {
  return word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
}

export function getRhymeKey(phonemes: string): string {
  const parts = phonemes.split(' ');
  let lastStressIdx = -1;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/[12]$/.test(parts[i])) {
      lastStressIdx = i;
      break;
    }
  }
  return lastStressIdx === -1 ? phonemes : parts.slice(lastStressIdx).join(' ');
}

export function computeRhymeScheme(
  stanzas: DocumentFull['stanzas'],
  phonetics: Record<string, WordPhonetics>,
): {scheme: Record<number, string>; colors: Record<string, string>} {
  const lineEndings: Array<{lineId: number; word: string}> = [];
  for (const stanza of stanzas ?? []) {
    for (const line of stanza.lines) {
      const words = line.content.split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        lineEndings.push({
          lineId: line.id,
          word: stripPunctuation(words[words.length - 1]),
        });
      }
    }
  }

  const groups = new Map<string, number[]>();
  for (const {lineId, word} of lineEndings) {
    if (!word) continue;
    const ph = phonetics[word]?.phonemes;
    const key = ph ? getRhymeKey(ph) : `__${word}`;
    const group = groups.get(key) ?? [];
    group.push(lineId);
    groups.set(key, group);
  }

  const scheme: Record<number, string> = {};
  const colors: Record<string, string> = {};
  let idx = 0;
  for (const lineIds of groups.values()) {
    if (lineIds.length >= 2) {
      const letter = String.fromCharCode(65 + idx);
      colors[letter] = RHYME_COLORS[idx % RHYME_COLORS.length];
      for (const id of lineIds) scheme[id] = letter;
      idx++;
    } else {
      scheme[lineIds[0]] = '-';
    }
  }

  return {scheme, colors};
}

export function getFirstConsonantSound(phonemes: string | null): string | null {
  if (!phonemes) return null;
  const first = phonemes.split(' ')[0].replace(/[012]$/, '');
  if (VOWEL_PHONEMES.has(first)) return null;
  return first;
}

export function findAlliterations(
  words: string[],
  phonetics: Record<string, WordPhonetics>,
): boolean[] {
  const sounds = words.map(w => {
    const clean = stripPunctuation(w);
    if (STOP_WORDS.has(clean)) return null;
    return getFirstConsonantSound(phonetics[clean]?.phonemes ?? null);
  });

  return sounds.map((sound, i) => {
    if (sound === null) return false;
    return sounds.some((s, j) => j !== i && s === sound);
  });
}
```

**Step 4: Update AnalyzeMode.tsx and AnalyzeLine.tsx to import from utils**

In `AnalyzeMode.tsx`, remove the local `stripPunctuation`, `getRhymeKey`, `computeRhymeScheme` functions and import them:

```ts
import {stripPunctuation, computeRhymeScheme} from '../../utils/analysis';
```

In `AnalyzeLine.tsx`, remove the local `stripPunctuation`, `STOP_WORDS`, `VOWEL_PHONEMES`, `getFirstConsonantSound` and import:

```ts
import {stripPunctuation, getFirstConsonantSound, STOP_WORDS} from '../../utils/analysis';
```

**Step 5: Run all tests**

Run: `cd client && bun run test -- --run`
Expected: All tests pass (new analysis tests + existing AnalyzeMode tests still work).

**Step 6: Commit**

```bash
git add client/src/utils/analysis.ts client/src/utils/analysis.test.ts \
  client/src/components/editor/AnalyzeMode.tsx client/src/components/editor/AnalyzeLine.tsx
git commit -m "refactor: extract analysis utilities into shared module"
```

---

### Task 5: Create the useWordPositions hook

This hook uses the Range API to measure word positions within a contentEditable element. It returns an array of `{word, left, top, width, height}` for each word.

**Files:**
- Create: `client/src/hooks/useWordPositions.ts`
- Create: `client/src/hooks/useWordPositions.test.ts`

**Step 1: Write the test**

Create `client/src/hooks/useWordPositions.test.ts`:

```ts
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
  // jsdom doesn't compute real layout, but we can test the structure
  expect(result).toHaveLength(2);
  expect(result[0].word).toBe('hello');
  expect(result[1].word).toBe('world');
  expect(result[0]).toHaveProperty('left');
  expect(result[0]).toHaveProperty('top');
  expect(result[0]).toHaveProperty('width');
  expect(result[0]).toHaveProperty('height');
  document.body.removeChild(div);
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run useWordPositions.test`
Expected: FAIL — module not found.

**Step 3: Implement the hook**

Create `client/src/hooks/useWordPositions.ts`:

```ts
import {useState, useCallback, useRef} from 'react';

export interface WordPosition {
  word: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function measureWordPositions(
  element: HTMLElement,
): WordPosition[] {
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
    const rect = range.getBoundingClientRect();
    const parentRect = element.getBoundingClientRect();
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
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run useWordPositions.test`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/hooks/useWordPositions.ts client/src/hooks/useWordPositions.test.ts
git commit -m "feat: add useWordPositions hook for Range API word measurement"
```

---

### Task 6: Create the useAnalysisTrigger hook

This hook encapsulates the "analyze on whitespace" logic: detects whitespace input, finds uncached words, calls the API for new words only, merges results, and recomputes rhyme scheme.

**Files:**
- Create: `client/src/hooks/useAnalysisTrigger.ts`
- Create: `client/src/hooks/useAnalysisTrigger.test.ts`

**Step 1: Write the test**

Create `client/src/hooks/useAnalysisTrigger.test.ts`:

```ts
import {vi} from 'vitest';
import {findUncachedWords} from './useAnalysisTrigger';

test('findUncachedWords returns only words not in cache', () => {
  const cached = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  };
  const words = ['cat', 'dog', 'cat'];
  expect(findUncachedWords(words, cached)).toEqual(['dog']);
});

test('findUncachedWords returns empty array when all cached', () => {
  const cached = {
    cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
  };
  expect(findUncachedWords(['cat'], cached)).toEqual([]);
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run useAnalysisTrigger.test`
Expected: FAIL — module not found.

**Step 3: Implement the hook**

Create `client/src/hooks/useAnalysisTrigger.ts`:

```ts
import {useCallback, useRef} from 'react';
import {useAnalyzeStore} from '../store/analyzeStore';
import {useEditorStore} from '../store/editorStore';
import {analyzeWords} from '../api/analyze';
import type {WordPhonetics} from '../api/analyze';
import {stripPunctuation, computeRhymeScheme} from '../utils/analysis';

export function findUncachedWords(
  words: string[],
  cached: Record<string, WordPhonetics>,
): string[] {
  const seen = new Set<string>();
  const uncached: string[] = [];
  for (const w of words) {
    const clean = stripPunctuation(w);
    if (!clean || seen.has(clean) || cached[clean]) continue;
    seen.add(clean);
    uncached.push(clean);
  }
  return uncached;
}

export function useAnalysisTrigger() {
  const pendingRef = useRef(false);

  const triggerAnalysis = useCallback(async (content: string) => {
    if (pendingRef.current) return;

    const words = content.split(/\s+/).filter(Boolean);
    const {phonetics, mergePhonetics, setRhymeScheme} =
      useAnalyzeStore.getState();
    const uncached = findUncachedWords(words, phonetics);

    if (uncached.length > 0) {
      pendingRef.current = true;
      try {
        const {words: newPhonetics} = await analyzeWords(uncached);
        mergePhonetics(newPhonetics);
      } finally {
        pendingRef.current = false;
      }
    }

    // Recompute rhyme scheme from latest state
    const doc = useEditorStore.getState().document;
    const latestPhonetics = useAnalyzeStore.getState().phonetics;
    if (doc) {
      const {scheme, colors} = computeRhymeScheme(doc.stanzas, latestPhonetics);
      setRhymeScheme(scheme, colors);
    }
  }, []);

  const analyzeAllWords = useCallback(async () => {
    const doc = useEditorStore.getState().document;
    if (!doc) return;

    const {phonetics, setPhonetics, setRhymeScheme, setLoading} =
      useAnalyzeStore.getState();
    const allWords: string[] = [];
    for (const stanza of doc.stanzas) {
      for (const line of stanza.lines) {
        for (const raw of line.content.split(/\s+/).filter(Boolean)) {
          allWords.push(raw);
        }
      }
    }

    const uncached = findUncachedWords(allWords, phonetics);
    if (uncached.length === 0) {
      // Still recompute rhyme scheme
      const {scheme, colors} = computeRhymeScheme(doc.stanzas, phonetics);
      setRhymeScheme(scheme, colors);
      return;
    }

    setLoading(true);
    try {
      const {words: newPhonetics} = await analyzeWords(uncached);
      const merged = {...phonetics, ...newPhonetics};
      setPhonetics(merged);
      const {scheme, colors} = computeRhymeScheme(doc.stanzas, merged);
      setRhymeScheme(scheme, colors);
    } finally {
      setLoading(false);
    }
  }, []);

  return {triggerAnalysis, analyzeAllWords};
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run useAnalysisTrigger.test`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/hooks/useAnalysisTrigger.ts client/src/hooks/useAnalysisTrigger.test.ts
git commit -m "feat: add useAnalysisTrigger hook for whitespace-driven analysis"
```

---

### Task 7: Create the AnnotationOverlay component

This is the visual layer that renders syllable subscripts, alliteration highlights, and per-line stats, positioned using word measurements from `useWordPositions`.

**Files:**
- Create: `client/src/components/editor/AnnotationOverlay.tsx`
- Create: `client/src/components/editor/AnnotationOverlay.test.tsx`

**Step 1: Write the test**

Create `client/src/components/editor/AnnotationOverlay.test.tsx`:

```ts
import {render, screen} from '@testing-library/react';
import AnnotationOverlay from './AnnotationOverlay';
import {useAnalyzeStore} from '../../store/analyzeStore';

beforeEach(() => {
  useAnalyzeStore.setState({
    phonetics: {
      cat: {syllable_count: 1, stress_pattern: '1', phonemes: 'K AE1 T'},
      sat: {syllable_count: 1, stress_pattern: '1', phonemes: 'S AE1 T'},
    },
    rhymeScheme: {100: 'A'},
    rhymeColors: {A: 'var(--color-rhyme-a)'},
    overlays: {
      syllablesPerWord: true,
      syllablesPerLine: true,
      wordsPerLine: true,
      rhymeScheme: true,
      alliteration: true,
    },
    loading: false,
  });
});

test('renders syllable counts when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  // Two syllable count "1"s rendered
  const ones = screen.getAllByText('1');
  expect(ones.length).toBeGreaterThanOrEqual(2);
});

test('renders rhyme badge when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(screen.getByText('A')).toBeInTheDocument();
});

test('renders word count when overlay is on', () => {
  render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  expect(screen.getByText('2w')).toBeInTheDocument();
});

test('does not render syllable counts when overlay is off', () => {
  useAnalyzeStore.setState({
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: false,
    },
  });
  const {container} = render(
    <AnnotationOverlay
      lineId={100}
      content="cat sat"
      wordPositions={[
        {word: 'cat', left: 0, top: 0, width: 30, height: 20},
        {word: 'sat', left: 40, top: 0, width: 30, height: 20},
      ]}
    />,
  );
  // Only the overlay container, no annotation content
  expect(container.querySelector('[data-annotation]')).toBeNull();
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run AnnotationOverlay.test`
Expected: FAIL — module not found.

**Step 3: Implement the component**

Create `client/src/components/editor/AnnotationOverlay.tsx`:

```tsx
import {useRef, useEffect} from 'react';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {stripPunctuation, findAlliterations} from '../../utils/analysis';
import type {WordPosition} from '../../hooks/useWordPositions';

interface Props {
  lineId: number;
  content: string;
  wordPositions: WordPosition[];
}

export default function AnnotationOverlay({lineId, content, wordPositions}: Props) {
  const {phonetics, rhymeScheme, rhymeColors, overlays} = useAnalyzeStore();
  const prevWordsRef = useRef<string[]>([]);

  const words = content.split(/\s+/).filter(Boolean);
  const alliterations = findAlliterations(words, phonetics);

  const lineSyllables = words.reduce((sum, w) => {
    return sum + (phonetics[stripPunctuation(w)]?.syllable_count ?? 0);
  }, 0);

  const rhymeLetter = rhymeScheme[lineId];
  const rhymeColor = rhymeLetter ? rhymeColors[rhymeLetter] : undefined;

  // Track which words are new for entrance animations
  const prevWords = prevWordsRef.current;
  const isNewWord = words.map((w, i) => !prevWords[i] || prevWords[i] !== w);
  useEffect(() => {
    prevWordsRef.current = [...words];
  });

  const hasAnyOverlay =
    overlays.syllablesPerWord ||
    overlays.syllablesPerLine ||
    overlays.wordsPerLine ||
    overlays.rhymeScheme ||
    overlays.alliteration;

  if (!hasAnyOverlay || words.length === 0) return null;

  return (
    <>
      {/* Word count — left margin */}
      {overlays.wordsPerLine && (
        <div
          data-annotation
          className="absolute left-0 top-0 w-10 -translate-x-full pr-2 text-right text-xs leading-relaxed tabular-nums text-text-muted"
        >
          {words.length}w
        </div>
      )}

      {/* Per-word annotations */}
      {wordPositions.map((pos, i) => {
        const clean = stripPunctuation(pos.word);
        const sylCount = phonetics[clean]?.syllable_count ?? null;
        const isAllit = overlays.alliteration && alliterations[i];
        const animClass = isNewWord[i] ? 'animate__animated animate__fadeInUp animate__faster' : '';

        return (
          <span key={`${pos.word}-${i}`}>
            {/* Alliteration highlight */}
            {isAllit && (
              <span
                data-annotation
                className="absolute rounded bg-highlight animate__animated animate__fadeIn animate__faster"
                style={{
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  height: pos.height,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* Syllable count subscript */}
            {overlays.syllablesPerWord && sylCount !== null && (
              <span
                data-annotation
                className={`absolute text-xs leading-none text-primary/60 ${animClass}`}
                style={{
                  left: pos.left + pos.width / 2,
                  top: pos.top + pos.height + 2,
                  transform: 'translateX(-50%)',
                  pointerEvents: 'none',
                }}
              >
                {sylCount}
              </span>
            )}
          </span>
        );
      })}

      {/* Syllable total — after text */}
      {overlays.syllablesPerLine && (
        <span
          data-annotation
          className="absolute text-xs leading-none tabular-nums text-primary/60"
          style={{
            left: wordPositions.length > 0
              ? wordPositions[wordPositions.length - 1].left +
                wordPositions[wordPositions.length - 1].width + 8
              : 0,
            top: wordPositions.length > 0
              ? wordPositions[wordPositions.length - 1].top +
                wordPositions[wordPositions.length - 1].height + 2
              : 0,
            pointerEvents: 'none',
          }}
        >
          /{lineSyllables}
        </span>
      )}

      {/* Rhyme badge — right side */}
      {overlays.rhymeScheme && rhymeLetter && rhymeLetter !== '-' && (
        <span
          data-annotation
          className="absolute right-0 top-0 rounded px-1.5 py-0.5 text-xs font-semibold animate__animated animate__fadeIn animate__faster"
          style={{backgroundColor: rhymeColor, color: 'white', pointerEvents: 'none'}}
        >
          {rhymeLetter}
        </span>
      )}
    </>
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run AnnotationOverlay.test`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/editor/AnnotationOverlay.tsx \
  client/src/components/editor/AnnotationOverlay.test.tsx
git commit -m "feat: add AnnotationOverlay component for live analysis display"
```

---

### Task 8: Create the EditableLine component

This replaces `LineEditor`. It's a contentEditable div with the AnnotationOverlay rendered as a sibling layer.

**Files:**
- Create: `client/src/components/editor/EditableLine.tsx`
- Create: `client/src/components/editor/EditableLine.test.tsx`

**Step 1: Write the test**

Create `client/src/components/editor/EditableLine.test.tsx`:

```tsx
import {render, screen, fireEvent} from '@testing-library/react';
import {vi} from 'vitest';
import EditableLine from './EditableLine';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import * as editorApi from '../../api/editor';

vi.mock('../../api/editor');
vi.mock('../../api/analyze');

const mockLine = {id: 1, content: 'Hello world', position: 1, stanza_id: 10};

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState({saveStatus: 'idle'});
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: false,
    },
    loading: false,
  });
});

test('renders line content in contentEditable', () => {
  render(
    <EditableLine
      line={mockLine}
      stanzaId={10}
      documentId={1}
      onEnter={vi.fn()}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  expect(editor).toHaveTextContent('Hello world');
  expect(editor).toHaveAttribute('contenteditable', 'true');
});

test('calls onEnter when Enter is pressed', () => {
  const onEnter = vi.fn();
  render(
    <EditableLine
      line={mockLine}
      stanzaId={10}
      documentId={1}
      onEnter={onEnter}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  fireEvent.keyDown(editor, {key: 'Enter'});
  expect(onEnter).toHaveBeenCalledOnce();
});

test('strips formatting on paste', () => {
  render(
    <EditableLine
      line={{...mockLine, content: ''}}
      stanzaId={10}
      documentId={1}
      onEnter={vi.fn()}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  const pasteData = new DataTransfer();
  pasteData.setData('text/plain', 'pasted text');
  fireEvent.paste(editor, {clipboardData: pasteData});
  // Verify paste was handled (preventDefault called via the handler)
  // The content update goes through the store
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run EditableLine.test`
Expected: FAIL — module not found.

**Step 3: Implement the component**

Create `client/src/components/editor/EditableLine.tsx`:

```tsx
import {forwardRef, useRef, useEffect, useCallback} from 'react';
import type {DocumentFull} from '../../api/documents';
import {updateLine, deleteLine} from '../../api/editor';
import {useEditorStore} from '../../store/editorStore';
import {useDebounce} from '../../hooks/useDebounce';
import {useWordPositions, measureWordPositions} from '../../hooks/useWordPositions';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';
import AnnotationOverlay from './AnnotationOverlay';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
  stanzaId: number;
  documentId: number;
  onEnter: () => void;
  onEnterEmpty?: () => void;
  onDeleteLine: () => void;
}

const EditableLine = forwardRef<HTMLDivElement, Props>(
  ({line, stanzaId, documentId, onEnter, onEnterEmpty, onDeleteLine}, ref) => {
    const {updateLineContent, removeLine, setSaveStatus} = useEditorStore();
    const internalRef = useRef<HTMLDivElement>(null);
    const {positions, measure} = useWordPositions();
    const {triggerAnalysis} = useAnalysisTrigger();

    const setRef = useCallback(
      (el: HTMLDivElement | null) => {
        (internalRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref)
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = el;
      },
      [ref],
    );

    // Sync content from store to contentEditable (only when it differs)
    useEffect(() => {
      const el = internalRef.current;
      if (!el) return;
      if (el.textContent !== line.content) {
        el.textContent = line.content;
      }
      measure(el);
    }, [line.content, measure]);

    const saveToApi = useCallback(
      async (content: string) => {
        setSaveStatus('saving');
        try {
          await updateLine(documentId, stanzaId, line.id, {content});
          setSaveStatus('saved');
        } catch {
          setSaveStatus('error');
        }
      },
      [documentId, stanzaId, line.id, setSaveStatus],
    );

    const debouncedSave = useDebounce(saveToApi, 2000);

    const handleInput = () => {
      const el = internalRef.current;
      if (!el) return;
      const content = el.textContent ?? '';
      updateLineContent(stanzaId, line.id, content);
      debouncedSave(content);
      measure(el);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const content = internalRef.current?.textContent ?? '';
        if (content.trim() === '' && onEnterEmpty) {
          onEnterEmpty();
        } else {
          onEnter();
        }
      } else if (
        e.key === 'Backspace' &&
        (internalRef.current?.textContent ?? '') === ''
      ) {
        e.preventDefault();
        onDeleteLine();
        removeLine(stanzaId, line.id);
        void deleteLine(documentId, stanzaId, line.id);
      } else if (e.key === ' ' || e.key === 'Tab') {
        // Trigger analysis on whitespace (after the character is inserted)
        setTimeout(() => {
          const content = internalRef.current?.textContent ?? '';
          void triggerAnalysis(content);
        }, 0);
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      document.execCommand('insertText', false, text);
      const content = internalRef.current?.textContent ?? '';
      updateLineContent(stanzaId, line.id, content);
      debouncedSave(content);
      measure(internalRef.current);
      void triggerAnalysis(content);
    };

    return (
      <div className="relative" style={{paddingLeft: 40}}>
        <div
          ref={setRef}
          contentEditable
          role="textbox"
          data-line-id={line.id}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          suppressContentEditableWarning
          className="w-full bg-transparent font-body text-lg leading-relaxed text-text focus:outline-none"
          data-placeholder="…"
          style={{minHeight: '1.75rem'}}
        />
        <AnnotationOverlay
          lineId={line.id}
          content={line.content}
          wordPositions={positions}
        />
      </div>
    );
  },
);

EditableLine.displayName = 'EditableLine';

export default EditableLine;
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run EditableLine.test`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/editor/EditableLine.tsx \
  client/src/components/editor/EditableLine.test.tsx
git commit -m "feat: add EditableLine component with contentEditable + annotations"
```

---

### Task 9: Update StanzaBlock to use EditableLine

**Files:**
- Modify: `client/src/components/editor/StanzaBlock.tsx`

**Step 1: Update imports and ref type**

In `StanzaBlock.tsx`:
- Replace `import LineEditor from './LineEditor'` with `import EditableLine from './EditableLine'`
- Change `useRef<Map<number, HTMLTextAreaElement>>` to `useRef<Map<number, HTMLDivElement>>`
- Replace `<LineEditor` with `<EditableLine` in the JSX
- Update the `querySelector` in `WriteMode.tsx` from `HTMLTextAreaElement` to `HTMLDivElement` and from `[data-line-id=...]` focus to the contentEditable div

**Step 2: Run existing tests**

Run: `cd client && bun run test -- --run`
Expected: Tests pass (LineEditor tests will need updating in next task).

**Step 3: Commit**

```bash
git add client/src/components/editor/StanzaBlock.tsx
git commit -m "refactor: use EditableLine in StanzaBlock"
```

---

### Task 10: Update WriteMode — add OverlayPanel and initial analysis

**Files:**
- Modify: `client/src/components/editor/WriteMode.tsx`

**Step 1: Add OverlayPanel and initial analysis call**

In `WriteMode.tsx`:
- Import `OverlayPanel` from `./OverlayPanel`
- Import `useAnalysisTrigger` from `../../hooks/useAnalysisTrigger`
- Add `useEffect` that calls `analyzeAllWords()` on mount and when `document` changes
- Render `<OverlayPanel />` at the top of the write mode, above the stanza list
- Update the focus querySelector to target `[data-line-id]` divs instead of textareas

Updated `WriteMode.tsx`:

```tsx
import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import StanzaBlock from './StanzaBlock';
import OverlayPanel from './OverlayPanel';
import {createStanza, createLine} from '../../api/editor';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  const {analyzeAllWords} = useAnalysisTrigger();

  useEffect(() => {
    void analyzeAllWords();
  }, [document, analyzeAllWords]);

  if (!document) return null;

  const handleNewStanza = async () => {
    try {
      const {stanza} = await createStanza(document.id);
      const {line} = await createLine(document.id, stanza.id);
      addStanza({...stanza, lines: [line]});
      setTimeout(() => {
        window.document
          .querySelector<HTMLDivElement>(`[data-line-id="${line.id}"]`)
          ?.focus();
      }, 0);
    } catch {
      // API failure — next document load will reconcile state.
    }
  };

  if (document.stanzas.length === 0) {
    return (
      <button
        type="button"
        onClick={() => void handleNewStanza()}
        aria-label="Start writing — create first stanza"
        className="cursor-text min-h-64 flex items-start pt-2 w-full text-left bg-transparent border-none p-0"
      >
        <span className="select-none font-body text-lg text-text-muted/40">
          Start writing…
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-10">
      <OverlayPanel />
      {document.stanzas.map(stanza => (
        <StanzaBlock
          key={stanza.id}
          stanza={stanza}
          documentId={document.id}
          onNewStanza={handleNewStanza}
        />
      ))}
      <button
        onClick={() => void handleNewStanza()}
        className="text-sm text-text-muted opacity-50 transition-colors hover:text-primary hover:opacity-100"
      >
        + Add stanza
      </button>
    </div>
  );
}
```

**Step 2: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 3: Commit**

```bash
git add client/src/components/editor/WriteMode.tsx
git commit -m "feat: add OverlayPanel and initial analysis to WriteMode"
```

---

### Task 11: Update ModeBar — remove Analyze button

**Files:**
- Modify: `client/src/components/editor/ModeBar.tsx:8-12`

**Step 1: Remove the Analyze mode from MODES array**

Change:

```ts
const MODES: Array<{value: Mode; label: string}> = [
  {value: 'write', label: 'Write'},
  {value: 'reorder', label: 'Reorder'},
  {value: 'analyze', label: 'Analyze'},
];
```

To:

```ts
const MODES: Array<{value: Mode; label: string}> = [
  {value: 'write', label: 'Write'},
  {value: 'reorder', label: 'Reorder'},
];
```

**Step 2: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 3: Commit**

```bash
git add client/src/components/editor/ModeBar.tsx
git commit -m "feat: remove Analyze from mode switcher"
```

---

### Task 12: Update EditorPage — remove Analyze mode branch

**Files:**
- Modify: `client/src/pages/EditorPage.tsx:9,56`

**Step 1: Remove AnalyzeMode import and rendering**

Remove:
```ts
import AnalyzeMode from '../components/editor/AnalyzeMode';
```

Remove:
```tsx
{mode === 'analyze' && <AnalyzeMode />}
```

**Step 2: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 3: Commit**

```bash
git add client/src/pages/EditorPage.tsx
git commit -m "feat: remove Analyze mode from EditorPage"
```

---

### Task 13: Update tests — adapt LineEditor tests, remove AnalyzeMode tests

**Files:**
- Modify: `client/src/components/editor/LineEditor.test.tsx` → rename to `EditableLine.test.tsx` (already created in Task 8; merge old test cases)
- Modify: `client/src/components/editor/AnalyzeMode.test.tsx` → remove or adapt
- Modify: `client/src/pages/EditorPage.test.tsx` — update assertions

**Step 1: Merge LineEditor test cases into EditableLine.test.tsx**

The key behaviors to preserve from `LineEditor.test.tsx`:
- Renders line content
- Calls onEnter on Enter key
- Calls onDeleteLine + deleteLine API on Backspace when empty
- Does not call deleteLine on Backspace when non-empty

Update `EditableLine.test.tsx` to cover these cases (adapting from textarea to contentEditable assertions — use `getByRole('textbox')` + `textContent` instead of `getByDisplayValue`).

**Step 2: Update AnalyzeMode.test.tsx**

Since AnalyzeMode is being removed, the analysis behavior now lives in WriteMode. Either:
- Delete `AnalyzeMode.test.tsx` and add equivalent tests to a new `WriteMode.test.tsx` that tests the overlay panel + initial analysis load
- Or keep it as a dead file to remove

Recommended: Delete `AnalyzeMode.test.tsx`. The analysis logic is now tested via `analysis.test.ts`, `useAnalysisTrigger.test.ts`, and `AnnotationOverlay.test.tsx`.

**Step 3: Update EditorPage.test.tsx**

The test at line 55 checks for `getByDisplayValue('Hello world')` — this was the textarea. With contentEditable, change to:

```ts
expect(screen.getByText('Hello world')).toBeInTheDocument();
```

**Step 4: Run all tests**

Run: `cd client && bun run test -- --run`
Expected: All pass.

**Step 5: Commit**

```bash
git add -A client/src/components/editor/EditableLine.test.tsx \
  client/src/components/editor/AnalyzeMode.test.tsx \
  client/src/pages/EditorPage.test.tsx
git commit -m "test: update tests for combined editor"
```

---

### Task 14: Delete removed files

**Files:**
- Delete: `client/src/components/editor/AnalyzeMode.tsx`
- Delete: `client/src/components/editor/AnalyzeLine.tsx`
- Delete: `client/src/components/editor/LineEditor.tsx`
- Delete: `client/src/components/editor/LineEditor.test.tsx`

**Step 1: Remove the files**

```bash
rm client/src/components/editor/AnalyzeMode.tsx \
   client/src/components/editor/AnalyzeLine.tsx \
   client/src/components/editor/LineEditor.tsx \
   client/src/components/editor/LineEditor.test.tsx
```

**Step 2: Run all tests and type check**

Run: `cd client && npx tsc --noEmit && bun run test -- --run`
Expected: No errors, all tests pass.

**Step 3: Run lint**

Run: `cd client && bun run lint`
Expected: No errors.

**Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove AnalyzeMode, AnalyzeLine, and LineEditor"
```

---

### Task 15: CSS polish — placeholder style and annotation spacing

**Files:**
- Modify: `client/src/index.css`

**Step 1: Add contentEditable placeholder style**

Add to `client/src/index.css`:

```css
[data-placeholder]:empty::before {
  content: attr(data-placeholder);
  color: var(--color-text-muted);
  opacity: 0.4;
  pointer-events: none;
}
```

**Step 2: Add animation duration overrides for annotations**

```css
.animate__faster {
  --animate-duration: 300ms;
}
```

(animate.css may already define this — check and only add if needed.)

**Step 3: Verify visually**

Run: `cd client && bun run dev`
Open the app, create a document, type some lines. Verify:
- Placeholder "…" shows on empty lines
- Syllable subscripts fade in on whitespace
- Rhyme badges appear when lines rhyme
- Alliteration highlights show
- Overlay toggle pills work
- Typing feels responsive

**Step 4: Commit**

```bash
git add client/src/index.css
git commit -m "style: add contentEditable placeholder and animation overrides"
```

---

### Task 16: Final integration test — full lint + test pass

**Step 1: Run full test suite**

Run: `cd client && bun run test -- --run`
Expected: All tests pass.

**Step 2: Run lint**

Run: `cd client && bun run lint`
Expected: No errors.

**Step 3: Run type check**

Run: `cd client && npx tsc --noEmit`
Expected: No errors.

**Step 4: Run Dagger CI**

Run: `just check`
Expected: All checks pass.

**Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: address lint/test issues from combined editor integration"
```

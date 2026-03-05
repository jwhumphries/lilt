# Single ContentEditable Document Editor — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace per-line contentEditable divs with a single document-wide contentEditable for native text editor behavior (cross-line selection, natural cursor movement, seamless editing).

**Architecture:** One contentEditable div renders the full document as plain text. Lines = `\n`, stanza breaks = `\n\n`. Text is parsed on input, diffed against the store, and synced to the API with debouncing. Annotation overlays measure word positions within the single element and render per-line stats.

**Tech Stack:** React 19, TypeScript, Zustand, Vitest, Testing Library, Vite

---

### Task 1: Text Serialization Utilities

**Files:**
- Create: `client/src/utils/documentText.ts`
- Test: `client/src/utils/documentText.test.ts`

These pure functions convert between the store's structured document and plain text.

**Step 1: Write the failing tests**

```typescript
// client/src/utils/documentText.test.ts
import {describe, expect, test} from 'vitest';
import {serializeDocument, parseText} from './documentText';
import type {DocumentFull} from '../api/documents';

describe('serializeDocument', () => {
  test('serializes single stanza with lines', () => {
    const doc = {
      stanzas: [
        {
          id: 1,
          title: null,
          position: 0,
          document_id: 1,
          lines: [
            {id: 1, content: 'hello world', position: 0, stanza_id: 1},
            {id: 2, content: 'foo bar', position: 1, stanza_id: 1},
          ],
        },
      ],
    } as DocumentFull;
    expect(serializeDocument(doc)).toBe('hello world\nfoo bar');
  });

  test('serializes multiple stanzas with blank line separator', () => {
    const doc = {
      stanzas: [
        {
          id: 1,
          title: null,
          position: 0,
          document_id: 1,
          lines: [
            {id: 1, content: 'line one', position: 0, stanza_id: 1},
          ],
        },
        {
          id: 2,
          title: null,
          position: 1,
          document_id: 1,
          lines: [
            {id: 3, content: 'line two', position: 0, stanza_id: 2},
          ],
        },
      ],
    } as DocumentFull;
    expect(serializeDocument(doc)).toBe('line one\n\nline two');
  });

  test('serializes empty document', () => {
    const doc = {stanzas: []} as unknown as DocumentFull;
    expect(serializeDocument(doc)).toBe('');
  });
});

describe('parseText', () => {
  test('parses single stanza', () => {
    expect(parseText('hello world\nfoo bar')).toEqual([
      ['hello world', 'foo bar'],
    ]);
  });

  test('parses multiple stanzas separated by blank line', () => {
    expect(parseText('line one\n\nline two')).toEqual([
      ['line one'],
      ['line two'],
    ]);
  });

  test('parses empty string', () => {
    expect(parseText('')).toEqual([['']]);
  });

  test('handles trailing newline', () => {
    expect(parseText('hello\n')).toEqual([['hello', '']]);
  });

  test('handles multiple blank lines as single stanza break', () => {
    expect(parseText('a\n\n\nb')).toEqual([['a'], ['', 'b']]);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd client && bun run test -- src/utils/documentText.test.ts`
Expected: FAIL — module not found

**Step 3: Write the implementation**

```typescript
// client/src/utils/documentText.ts
import type {DocumentFull} from '../api/documents';

/**
 * Serialize a structured document into plain text.
 * Lines joined by \n, stanzas separated by \n\n.
 */
export function serializeDocument(doc: DocumentFull): string {
  return doc.stanzas
    .map(s => s.lines.map(l => l.content).join('\n'))
    .join('\n\n');
}

/**
 * Parse plain text into stanza groups of line strings.
 * Split on \n\n for stanzas, \n for lines within a stanza.
 */
export function parseText(text: string): string[][] {
  return text.split('\n\n').map(block => block.split('\n'));
}
```

**Step 4: Run tests to verify they pass**

Run: `cd client && bun run test -- src/utils/documentText.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/utils/documentText.ts client/src/utils/documentText.test.ts
git commit -m "feat: add text serialization/parsing utilities for single contentEditable"
```

---

### Task 2: Document Diffing Utility

**Files:**
- Modify: `client/src/utils/documentText.ts`
- Modify: `client/src/utils/documentText.test.ts`

This function diffs a parsed text structure against the existing store document to produce a list of API operations. It walks stanzas/lines in position order, matching by index.

**Step 1: Write the failing tests**

Add to `client/src/utils/documentText.test.ts`:

```typescript
import {serializeDocument, parseText, diffDocument} from './documentText';
// ... (keep existing imports and tests)

describe('diffDocument', () => {
  const baseLine = (overrides: Partial<DocumentFull['stanzas'][0]['lines'][0]>) => ({
    id: 0,
    content: '',
    position: 0,
    stanza_id: 1,
    ...overrides,
  });

  const baseStanza = (
    overrides: Partial<DocumentFull['stanzas'][0]>,
    lines: DocumentFull['stanzas'][0]['lines'] = [],
  ) => ({
    id: 0,
    title: null,
    position: 0,
    document_id: 1,
    lines,
    ...overrides,
  });

  test('detects line content update', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'old', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['new']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'updateLine', stanzaId: 1, lineId: 10, content: 'new'},
    ]);
  });

  test('no ops when content unchanged', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'same', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['same']];
    expect(diffDocument(parsed, doc)).toEqual([]);
  });

  test('detects new line appended to stanza', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first', 'second']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'createLine', stanzaId: 1, content: 'second', afterLineId: 10},
    ]);
  });

  test('detects line deletion', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
          baseLine({id: 11, content: 'second', position: 1, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'deleteLine', stanzaId: 1, lineId: 11},
    ]);
  });

  test('detects new stanza', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first'], ['new stanza']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'createStanza', lines: ['new stanza']},
    ]);
  });

  test('detects stanza deletion', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
        baseStanza({id: 2, position: 1}, [
          baseLine({id: 20, content: 'second', position: 0, stanza_id: 2}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'deleteStanza', stanzaId: 2},
    ]);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd client && bun run test -- src/utils/documentText.test.ts`
Expected: FAIL — diffDocument not exported

**Step 3: Write the implementation**

Add to `client/src/utils/documentText.ts`:

```typescript
export type DiffOp =
  | {type: 'updateLine'; stanzaId: number; lineId: number; content: string}
  | {type: 'createLine'; stanzaId: number; content: string; afterLineId: number | undefined}
  | {type: 'deleteLine'; stanzaId: number; lineId: number}
  | {type: 'createStanza'; lines: string[]}
  | {type: 'deleteStanza'; stanzaId: number};

/**
 * Diff a parsed text structure against the existing document.
 * Walks stanzas and lines by position, matching by index.
 * Returns a list of operations needed to sync store/API.
 */
export function diffDocument(
  parsed: string[][],
  doc: DocumentFull,
): DiffOp[] {
  const ops: DiffOp[] = [];
  const maxStanzas = Math.max(parsed.length, doc.stanzas.length);

  for (let si = 0; si < maxStanzas; si++) {
    const stanza = doc.stanzas[si];
    const parsedLines = parsed[si];

    if (!parsedLines) {
      // Stanza was deleted
      ops.push({type: 'deleteStanza', stanzaId: stanza.id});
      continue;
    }

    if (!stanza) {
      // New stanza
      ops.push({type: 'createStanza', lines: parsedLines});
      continue;
    }

    // Diff lines within stanza
    const maxLines = Math.max(parsedLines.length, stanza.lines.length);
    for (let li = 0; li < maxLines; li++) {
      const line = stanza.lines[li];
      const parsedContent = parsedLines[li];

      if (parsedContent === undefined) {
        // Line was deleted
        ops.push({type: 'deleteLine', stanzaId: stanza.id, lineId: line.id});
      } else if (!line) {
        // New line
        const afterLine = stanza.lines[li - 1];
        ops.push({
          type: 'createLine',
          stanzaId: stanza.id,
          content: parsedContent,
          afterLineId: afterLine?.id,
        });
      } else if (line.content !== parsedContent) {
        // Content changed
        ops.push({
          type: 'updateLine',
          stanzaId: stanza.id,
          lineId: line.id,
          content: parsedContent,
        });
      }
    }
  }

  return ops;
}
```

**Step 4: Run tests to verify they pass**

Run: `cd client && bun run test -- src/utils/documentText.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/utils/documentText.ts client/src/utils/documentText.test.ts
git commit -m "feat: add document diffing utility for text-to-store reconciliation"
```

---

### Task 3: Adapt useWordPositions for Line-Grouped Output

**Files:**
- Modify: `client/src/hooks/useWordPositions.ts`
- Modify: `client/src/hooks/useWordPositions.test.ts`

The hook now measures all words in a single element and groups them by line (tracking `\n` boundaries in the text).

**Step 1: Write the failing tests**

Replace `client/src/hooks/useWordPositions.test.ts`:

```typescript
import {describe, expect, test, beforeAll, afterAll} from 'vitest';
import {measureWordPositions, measureLineGroupedPositions} from './useWordPositions';

const originalGetBoundingClientRect = Range.prototype.getBoundingClientRect;
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 50,
    height: 20,
    top: 0,
    right: 50,
    bottom: 20,
    left: 0,
    toJSON: () => '',
  });
});
afterAll(() => {
  Range.prototype.getBoundingClientRect = originalGetBoundingClientRect;
});

describe('measureWordPositions', () => {
  test('returns empty array for empty text', () => {
    const el = document.createElement('div');
    el.textContent = '';
    expect(measureWordPositions(el)).toEqual([]);
  });

  test('extracts words from text node', () => {
    const el = document.createElement('div');
    el.textContent = 'hello world';
    const positions = measureWordPositions(el);
    expect(positions).toHaveLength(2);
    expect(positions[0].word).toBe('hello');
    expect(positions[1].word).toBe('world');
  });

  test('each position has dimensional properties', () => {
    const el = document.createElement('div');
    el.textContent = 'test';
    const [pos] = measureWordPositions(el);
    expect(pos).toHaveProperty('left');
    expect(pos).toHaveProperty('top');
    expect(pos).toHaveProperty('width');
    expect(pos).toHaveProperty('height');
  });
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
```

**Step 2: Run tests to verify they fail**

Run: `cd client && bun run test -- src/hooks/useWordPositions.test.ts`
Expected: FAIL — measureLineGroupedPositions not exported

**Step 3: Write the implementation**

Update `client/src/hooks/useWordPositions.ts`:

```typescript
import {useState, useCallback, useRef} from 'react';

export interface WordPosition {
  word: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LineGroup {
  lineIndex: number;
  words: WordPosition[];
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

/**
 * Measure all words in a single contentEditable element,
 * grouped by line (split on \n boundaries in the text).
 */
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
```

**Step 4: Run tests to verify they pass**

Run: `cd client && bun run test -- src/hooks/useWordPositions.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/hooks/useWordPositions.ts client/src/hooks/useWordPositions.test.ts
git commit -m "feat: add line-grouped word position measurement for single contentEditable"
```

---

### Task 4: Create DocumentEditor Component

**Files:**
- Create: `client/src/components/editor/DocumentEditor.tsx`
- Create: `client/src/components/editor/DocumentEditor.test.tsx`

This is the core new component: a single contentEditable that replaces StanzaBlock + EditableLine for write mode.

**Step 1: Write the failing tests**

```typescript
// client/src/components/editor/DocumentEditor.test.tsx
import {describe, test, expect, beforeEach, beforeAll, afterAll, vi} from 'vitest';
import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import DocumentEditor from './DocumentEditor';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import type {DocumentFull} from '../../api/documents';

vi.mock('../../api/editor');
vi.mock('../../api/analyze', () => ({
  analyzeWords: vi.fn().mockResolvedValue({words: {}}),
}));

const originalGetBoundingClientRect = Range.prototype.getBoundingClientRect;
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0, y: 0, width: 50, height: 20,
    top: 0, right: 50, bottom: 20, left: 0,
    toJSON: () => '',
  });
});
afterAll(() => {
  Range.prototype.getBoundingClientRect = originalGetBoundingClientRect;
});

const mockDoc: DocumentFull = {
  id: 1,
  title: 'Test',
  description: null,
  rhyme_scheme: null,
  word_count: 4,
  line_count: 2,
  tags: [],
  updated_at: '',
  created_at: '',
  stanzas: [
    {
      id: 1,
      title: null,
      position: 0,
      document_id: 1,
      lines: [
        {id: 10, content: 'hello world', position: 0, stanza_id: 1},
        {id: 11, content: 'foo bar', position: 1, stanza_id: 1},
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState({
    document: mockDoc,
    mode: 'write',
    saveStatus: 'idle',
  });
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

describe('DocumentEditor', () => {
  test('renders a single contentEditable with document text', () => {
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(editor.textContent).toBe('hello world\nfoo bar');
  });

  test('renders multi-stanza document with blank line separator', () => {
    useEditorStore.setState({
      document: {
        ...mockDoc,
        stanzas: [
          ...mockDoc.stanzas,
          {
            id: 2,
            title: null,
            position: 1,
            document_id: 1,
            lines: [
              {id: 20, content: 'second stanza', position: 0, stanza_id: 2},
            ],
          },
        ],
      },
    });
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor.textContent).toBe('hello world\nfoo bar\n\nsecond stanza');
  });

  test('uses white-space pre-wrap for natural line rendering', () => {
    render(<DocumentEditor />);
    const editor = screen.getByRole('textbox');
    expect(editor.style.whiteSpace).toBe('pre-wrap');
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `cd client && bun run test -- src/components/editor/DocumentEditor.test.tsx`
Expected: FAIL — module not found

**Step 3: Write the implementation**

```typescript
// client/src/components/editor/DocumentEditor.tsx
import {useRef, useEffect, useCallback} from 'react';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {useDebounce} from '../../hooks/useDebounce';
import {useLineGroupedPositions} from '../../hooks/useWordPositions';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';
import {serializeDocument, parseText, diffDocument} from '../../utils/documentText';
import type {DiffOp} from '../../utils/documentText';
import {
  createStanza,
  createLine,
  updateLine,
  deleteLine,
  deleteStanza,
} from '../../api/editor';
import AnnotationOverlay from './AnnotationOverlay';
import {stripPunctuation} from '../../utils/analysis';

export default function DocumentEditor() {
  const {document: doc, setSaveStatus} = useEditorStore();
  const editorRef = useRef<HTMLDivElement>(null);
  const {groups, measure} = useLineGroupedPositions();
  const {triggerAnalysis} = useAnalysisTrigger();
  const lastSyncedRef = useRef<string>('');

  // Serialize document to text and set on mount / external changes
  useEffect(() => {
    const el = editorRef.current;
    if (!el || !doc) return;
    const text = serializeDocument(doc);
    if (el.textContent !== text) {
      el.textContent = text;
    }
    lastSyncedRef.current = text;
    measure(el);
  }, [doc?.id, measure]); // Only re-serialize on document load, not every store change

  // Build a flat line map: [{stanzaId, lineId, content}, ...] in order
  const getLineMap = useCallback(() => {
    if (!doc) return [];
    const map: Array<{stanzaId: number; lineId: number}> = [];
    for (const stanza of doc.stanzas) {
      for (const line of stanza.lines) {
        map.push({stanzaId: stanza.id, lineId: line.id});
      }
      // Blank line between stanzas (not after last)
      if (stanza !== doc.stanzas[doc.stanzas.length - 1]) {
        map.push({stanzaId: -1, lineId: -1}); // sentinel for blank separator
      }
    }
    return map;
  }, [doc]);

  const applyOps = useCallback(
    async (ops: DiffOp[]) => {
      if (!doc || ops.length === 0) return;
      setSaveStatus('saving');
      try {
        for (const op of ops) {
          switch (op.type) {
            case 'updateLine':
              await updateLine(doc.id, op.stanzaId, op.lineId, {
                content: op.content,
              });
              break;
            case 'createLine':
              await createLine(doc.id, op.stanzaId, {content: op.content});
              break;
            case 'deleteLine':
              await deleteLine(doc.id, op.stanzaId, op.lineId);
              break;
            case 'createStanza': {
              const {stanza} = await createStanza(doc.id);
              for (const content of op.lines) {
                await createLine(doc.id, stanza.id, {content});
              }
              break;
            }
            case 'deleteStanza':
              await deleteStanza(doc.id, op.stanzaId);
              break;
          }
        }
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    },
    [doc, setSaveStatus],
  );

  const syncToApi = useDebounce((text: string) => {
    if (!doc) return;
    const parsed = parseText(text);
    const ops = diffDocument(parsed, doc);
    void applyOps(ops);
  }, 2000);

  const debouncedAnalysis = useDebounce(
    (text: string) => void triggerAnalysis(text),
    500,
  );

  const handleInput = () => {
    const el = editorRef.current;
    if (!el || !doc) return;

    // Read the current text — innerText preserves \n for block elements
    const text = el.innerText ?? '';

    // Normalize: if browser inserted <div>/<br> elements, reset to clean text node
    if (el.childNodes.length !== 1 || el.firstChild?.nodeType !== Node.TEXT_NODE) {
      const sel = window.getSelection();
      // Save cursor offset in text terms
      let cursorOffset = 0;
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const preRange = document.createRange();
        preRange.selectNodeContents(el);
        preRange.setEnd(range.startContainer, range.startOffset);
        cursorOffset = preRange.toString().length;
      }
      // Reset to single text node
      el.textContent = text;
      // Restore cursor
      if (sel && el.firstChild) {
        const newRange = document.createRange();
        const offset = Math.min(cursorOffset, text.length);
        newRange.setStart(el.firstChild, offset);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
    }

    // Update store with parsed structure
    const parsed = parseText(text);
    const stanzas = doc.stanzas;
    for (let si = 0; si < parsed.length && si < stanzas.length; si++) {
      const stanza = stanzas[si];
      for (let li = 0; li < parsed[si].length && li < stanza.lines.length; li++) {
        const line = stanza.lines[li];
        if (line.content !== parsed[si][li]) {
          useEditorStore.getState().updateLineContent(stanza.id, line.id, parsed[si][li]);
        }
      }
    }

    measure(el);
    syncToApi(text);
    debouncedAnalysis(text);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
    }
    handleInput();
  };

  if (!doc) return null;

  // Build line metadata for annotations
  const lines = doc.stanzas.flatMap(s => s.lines);
  // Include blank separator lines between stanzas
  const allTextLines: Array<{lineId: number | null; content: string; stanzaId: number | null}> = [];
  doc.stanzas.forEach((stanza, si) => {
    stanza.lines.forEach(line => {
      allTextLines.push({lineId: line.id, content: line.content, stanzaId: stanza.id});
    });
    if (si < doc.stanzas.length - 1) {
      allTextLines.push({lineId: null, content: '', stanzaId: null}); // blank separator
    }
  });

  return (
    <div className="relative" style={{paddingLeft: 40}}>
      <div
        ref={editorRef}
        contentEditable
        role="textbox"
        onInput={handleInput}
        onPaste={handlePaste}
        suppressContentEditableWarning
        className="w-full bg-transparent font-body text-lg text-text focus:outline-none"
        style={{whiteSpace: 'pre-wrap', minHeight: '10rem', lineHeight: 2}}
      />
      {/* Render per-line annotation overlays */}
      {groups.map((group, i) => {
        const lineMeta = allTextLines[i];
        if (!lineMeta || lineMeta.lineId === null) return null;
        return (
          <AnnotationOverlay
            key={lineMeta.lineId}
            lineId={lineMeta.lineId}
            content={lineMeta.content}
            wordPositions={group.words}
          />
        );
      })}
    </div>
  );
}
```

**Step 4: Run tests to verify they pass**

Run: `cd client && bun run test -- src/components/editor/DocumentEditor.test.tsx`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/editor/DocumentEditor.tsx client/src/components/editor/DocumentEditor.test.tsx
git commit -m "feat: add DocumentEditor component with single contentEditable"
```

---

### Task 5: Update AnnotationOverlay for Gutter Alignment

**Files:**
- Modify: `client/src/components/editor/AnnotationOverlay.tsx`
- Modify: `client/src/components/editor/AnnotationOverlay.test.tsx`

The AnnotationOverlay already works with arbitrary word positions. The only change needed is the gutter: instead of `absolute left-0 top-0` (which assumed a per-line container), the gutter now needs the line's vertical offset derived from the first word position.

**Step 1: Update the gutter positioning**

In `AnnotationOverlay.tsx`, change the gutter div to derive its top position from the first word position (or fall back to 0):

```typescript
// Replace the gutter <div> positioning:
// Old: className="absolute left-0 top-0 ..."
// New: use firstWordTop from positions

const firstWordTop = wordPositions.length > 0 ? wordPositions[0].top : 0;

// In JSX, the gutter div becomes:
<div
  data-annotation
  className="absolute left-0 flex w-10 flex-col items-end pr-1.5 text-xs tabular-nums"
  style={{top: firstWordTop + 6}}
>
```

**Step 2: Update tests to verify gutter still renders**

In `AnnotationOverlay.test.tsx`, ensure that tests pass with word positions that have non-zero top values. Existing tests should still pass since they test rendering presence, not exact positioning.

**Step 3: Run tests**

Run: `cd client && bun run test -- src/components/editor/AnnotationOverlay.test.tsx`
Expected: PASS

**Step 4: Commit**

```bash
git add client/src/components/editor/AnnotationOverlay.tsx client/src/components/editor/AnnotationOverlay.test.tsx
git commit -m "fix: adapt AnnotationOverlay gutter positioning for single contentEditable"
```

---

### Task 6: Update WriteMode to Use DocumentEditor

**Files:**
- Modify: `client/src/components/editor/WriteMode.tsx`
- Modify: `client/src/pages/EditorPage.test.tsx`

**Step 1: Replace StanzaBlock rendering with DocumentEditor**

```typescript
// client/src/components/editor/WriteMode.tsx
import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import DocumentEditor from './DocumentEditor';
import OverlayPanel from './OverlayPanel';
import {createStanza, createLine} from '../../api/editor';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';

export default function WriteMode() {
  const {document, addStanza} = useEditorStore();
  const {analyzeAllWords} = useAnalysisTrigger();

  useEffect(() => {
    void analyzeAllWords();
  }, [document?.id, analyzeAllWords]);

  if (!document) return null;

  const handleNewStanza = async () => {
    try {
      const {stanza} = await createStanza(document.id);
      const {line} = await createLine(document.id, stanza.id);
      addStanza({...stanza, lines: [line]});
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
    <div className="space-y-6">
      <OverlayPanel />
      <DocumentEditor />
    </div>
  );
}
```

**Step 2: Update EditorPage test**

The EditorPage test expects to find lines rendered as individual textboxes. Update it to expect a single textbox containing all line content.

Check `client/src/pages/EditorPage.test.tsx` for assertions that reference individual line textboxes or `data-line-id` attributes and update them to query the single textbox.

**Step 3: Run all tests**

Run: `just check`
Expected: PASS

**Step 4: Commit**

```bash
git add client/src/components/editor/WriteMode.tsx client/src/pages/EditorPage.test.tsx
git commit -m "feat: wire DocumentEditor into WriteMode, replacing StanzaBlock"
```

---

### Task 7: Cleanup and Integration Testing

**Files:**
- Possibly modify: `client/src/components/editor/EditableLine.test.tsx` (may need updates if imports break)
- Review: All editor tests

**Step 1: Run full suite**

Run: `just check`

Fix any lint or test failures that arise from the component swap. Common issues:
- EditorPage test referencing old DOM structure
- AnnotationOverlay tests that assumed per-line container positioning
- Import paths if anything references removed exports

**Step 2: Manual testing checklist**

With `just dev` running, verify in browser:
- [ ] Cross-line text selection (click-drag across lines)
- [ ] Shift-click selection across lines
- [ ] Cmd+A selects all text
- [ ] Arrow keys navigate across line boundaries
- [ ] Enter creates new line within stanza
- [ ] Double Enter (Enter on empty line) creates stanza break
- [ ] Backspace at line start joins with previous line
- [ ] Backspace on empty line between stanzas collapses break
- [ ] Syllable counts appear under words (aligned correctly)
- [ ] Gutter stats (word count, syllable total) appear per line
- [ ] Rhyme badges appear per line
- [ ] Alliteration highlights appear
- [ ] Overlay toggles work from panel
- [ ] Content persists after page reload (API sync)
- [ ] Paste works and strips formatting

**Step 3: Final commit**

```bash
git add -A
git commit -m "chore: cleanup and integration fixes for single contentEditable editor"
```

---

### Notes for Implementer

**DOM Normalization (Task 4):** Browsers insert `<div>` and `<br>` elements when pressing Enter in contentEditable. The `handleInput` function detects this (checking if the element has a single text node child) and normalizes back to plain text while preserving cursor position. This is critical — without it, word position measurement breaks.

**Stanza Separator Lines (Task 4):** In the text, stanzas are separated by `\n\n`, which creates a blank line. The `groups` array from `measureLineGroupedPositions` includes this blank line. When rendering annotations, skip groups where `lineMeta.lineId === null` (these are separator lines).

**Store Updates (Task 4):** The `handleInput` function updates the store immediately for content changes to existing lines (for reactivity), but defers structural changes (create/delete) to the API sync. This avoids creating/deleting stanzas on every keystroke during rapid editing.

**Reorder Mode:** `StanzaBlock` and `EditableLine` are NOT deleted — they're still used by `ReorderMode`. Only `WriteMode` changes.

**Existing `useWordPositions` hook:** Kept intact for backward compatibility with any code that still uses it (e.g., tests, reorder mode). The new `useLineGroupedPositions` hook is added alongside it.

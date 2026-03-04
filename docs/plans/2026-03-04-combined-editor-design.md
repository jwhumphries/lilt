# Combined Write + Analyze Editor

## Problem

Switching between Write and Analyze modes is clunky. Users lose context and flow when they have to toggle modes to see analysis stats while writing.

## Solution

Merge Write and Analyze into a single view. Analysis annotations (syllable counts, rhyme scheme, alliteration, word counts) appear live as the user types, using an overlay layer on top of contentEditable line editors.

## Architecture

### EditableLine Component

Each line becomes an `EditableLine` with two layers:

```
┌─ Line Container (relative) ─────────────────────────────────┐
│                                                              │
│  [word count]   contentEditable div        [rhyme badge]     │
│  left margin    (plain text, user types)    right side       │
│                                                              │
│  ┌─ Annotation Overlay (absolute, pointer-events: none) ──┐ │
│  │  Per-word positioned spans:                             │ │
│  │  - alliteration highlight (background behind word)      │ │
│  │  - syllable count subscript (below word)                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│                 [syllable total] inline after text            │
└──────────────────────────────────────────────────────────────┘
```

- contentEditable holds plain text only — no spans or formatting inside it
- Annotation overlay is absolutely positioned with `pointer-events: none`
- Word positions measured using the `Range` API on text nodes
- Alliteration highlights are colored rectangles positioned behind text
- Syllable subscripts are small labels positioned below each word

### Analysis Update Flow

```
User types → keystroke
    │
    ├─ Every keystroke: update editorStore (optimistic)
    │                   + debounced save to API (existing 2000ms)
    │
    └─ On whitespace (space/Enter/tab):
           │
           ├─ Extract words from current line
           ├─ Check analyzeStore.phonetics for unknown words
           ├─ If new words: POST /api/v1/analyze/words (only new words)
           │   Merge into analyzeStore.phonetics
           ├─ Recompute line-level stats (syllables, word count, alliteration)
           └─ Recompute rhyme scheme (only on Enter or last-word change)
```

Key optimizations:
- Incremental API calls — only fetch phonetics for uncached words
- Rhyme scheme computed client-side from cached phonetics
- Word count and alliteration are pure client-side, no API needed
- Phonetics cache persists across lines within a document

### Animation Strategy

**Entrances (animate.css ~300ms):**
- New syllable subscript → `fadeInUp`
- Rhyme badge appears/changes → `fadeIn`
- Alliteration highlight activates → `fadeIn`
- Word count / syllable total updates → `fadeIn`

**Transitions (CSS):**
- Rhyme badge color changes → `transition-colors`
- Annotation repositioning → `transition: left, top`
- Overlay toggle on/off → `transition-opacity`

**Exits (~200ms):**
- Deleted word's subscript/highlight → `fadeOut`
- Broken rhyme group → badge `fadeOut`

**Fast typing guard:** If multiple whitespace events fire in quick succession, skip entrance animations and show final state directly.

### Mode & Navigation Changes

- Mode switcher: 3 buttons → 2 (Write / Reorder)
- Overlay toggle pills move into WriteMode (from AnalyzeMode)
- Default overlays: rhyme scheme on, alliteration on, others off

### Component Changes

| Component | Action |
|-----------|--------|
| `AnalyzeMode.tsx` | Remove (absorbed into Write) |
| `AnalyzeLine.tsx` | Remove (replaced by annotation overlay) |
| `OverlayPanel.tsx` | Retain, move into WriteMode |
| `LineEditor.tsx` | Replace with new `EditableLine` |
| `WriteMode.tsx` | Add OverlayPanel, use EditableLine, initial analysis load |
| `StanzaBlock.tsx` | Use EditableLine instead of LineEditor |
| `EditorPage.tsx` | Remove `mode === 'analyze'` branch |
| `editorStore.ts` | Mode type: `'write' \| 'reorder'` |
| `analyzeStore.ts` | Retain as-is, consumed by WriteMode |

### Edge Cases

- **Cursor management:** Annotations are in a separate DOM layer, so contentEditable cursor is never disturbed
- **Paste:** Strip formatting, trigger full analysis of pasted text (not just on whitespace)
- **Loading:** Skeleton pulses on annotations while initial API call resolves
- **API failure:** Annotations don't appear; editing continues unaffected
- **Performance:** Limit re-measurement to current stanza on whitespace; full pass on Enter. Batch Range API measurements in `requestAnimationFrame`.

### New Dependency

- `animate.css` — lightweight CSS animation library for entrance/exit effects

# Single ContentEditable Document Editor

## Problem
Each line is its own contentEditable div, which prevents cross-line text selection and causes cursor placement bugs on line deletion. The editor should feel like a native text editor.

## Solution
Replace per-line contentEditable divs with one contentEditable for the whole document. Lines = `\n`, stanza breaks = `\n\n`. Browser handles selection, cursor movement, and editing natively.

## Text Representation
```
line one of stanza one\n
line two of stanza one\n
\n
line one of stanza two\n
line two of stanza two
```

Element uses `white-space: pre-wrap` so newlines render as line breaks.

## Text <-> Store Sync
- **Store -> DOM**: Serialize document into text string on mount and external store changes
- **DOM -> Store**: On input, read `innerText`, parse into stanza/line structure, diff against store, update changed lines
- **API sync**: 2s debounce, diffs to determine `updateLine`/`createLine`/`deleteLine` calls

## Annotations
- `useWordPositions` measures all words via Range API, grouped by line (tracking `\n` offsets)
- Each line gets gutter stats, per-word syllable subscripts, rhyme badge, alliteration highlights
- Positioned within the single element

## Key Behaviors (All Native)
- Selection: click-drag, shift-click, Cmd+A
- Arrow keys across lines
- Enter = new line (`\n`), double Enter = stanza break (`\n\n`)
- Backspace at line start joins with previous line
- Backspace on empty line between stanzas collapses stanza break

## What Changes
- `WriteMode` renders `DocumentEditor` instead of `StanzaBlock` list
- `StanzaBlock` / `EditableLine` kept only for reorder mode
- `AnnotationOverlay` adapted for line-grouped positions from single element
- `useWordPositions` returns positions grouped by line index
- New `DocumentEditor` component: single contentEditable + input parsing + API diff sync

## What Stays the Same
- `editorStore` data model (stanzas with lines)
- All API calls and endpoints
- `analyzeStore`, `useAnalysisTrigger`, analysis utilities
- Overlay toggles and panel

## Tricky Bits
- DOM normalization: browsers insert `<div>`/`<br>` on Enter; normalize via `innerText` + cursor preservation
- Diffing: map parsed text back to existing stanza/line IDs to update correct records
- Stanza visual separation: `\n\n` renders with extra vertical space via CSS

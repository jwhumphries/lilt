# Editor Screen Layout

## Top bar (full width, pinned to top)

A single horizontal bar spanning the full width, divided into three sections:

- **Left**: A small "← Documents" back link, followed by the document title in slightly heavier text (truncated with ellipsis if long)
- **Center**: A segmented pill control with three equal-width buttons — **Write**, **Reorder**, **Analyze**. The active button has a raised appearance against the pill background; inactive buttons are flat.
- **Right**: A small status label (roughly one-eighth of the bar width, right-aligned). Shows "Saving…", "Saved", or "Save failed" depending on state. The status container must always occupy its reserved width (one-eighth of the bar) even when idle — render an invisible placeholder element so that the rest of the right section does not reflow.

---

## Main content area

A centered column (roughly two-thirds of the viewport width at most) with even horizontal padding and generous top/bottom padding. Sits on a lightly tinted page background.

---

## Write mode

Lines of text grouped into stanzas, with a large vertical gap between stanza groups.

### Stanza

A loose vertical group containing:
- An optional stanza title in small all-caps text above the lines
- Lines stacked tightly
- A **"Remove stanza"** button hidden until the stanza is hovered, at which point it appears at the top-right corner of the group. Must be keyboard-focusable with a visible focus ring and operable with Enter/Space. On touch devices it must be reachable via a persistent context-action visible when the stanza has focus.

### Line

An auto-resizing single-column text field — no visible border or background, flush with the page. Grows vertically as content wraps. Placeholder text when empty.

### Footer

A small `+ Add stanza` text link below all stanzas.

### Empty document state

When the document has no stanzas: a tall focusable region (rendered as a `<button>`) occupying most of the content area height, with a faint placeholder label at the top-left. Activating it (click, Enter, or Space) creates the first stanza and focuses the cursor. Must have a visible focus ring and a touch-friendly hit target.

---

## Reorder mode

Same stanza and line grouping as Write mode, but each stanza and each line becomes a draggable block with a **drag handle** on the left edge. Lines can be reordered within a stanza or moved between stanzas.

**Keyboard reorder**: Each draggable item must also expose move-up / move-down controls operable via keyboard (focused with Tab, activated with Enter/Space) so drag is not the only path. Screen readers should announce the item's current position after a move.

**Touch reorder**: Handles must activate on long-press (or an explicit reorder-mode toggle) and provide clear visual affordance.

---

## Analyze mode

### Word analysis cap

The Document Analyze API enforces a **100-word server-side cap**. The frontend must truncate input to the first 100 words before submitting. When truncation occurs, append a note — e.g., *"Input truncated to 100 words"* — near the toggle bar / "Analyzing…" label so the user knows their document was trimmed. The "Analyzing…" label and toggle controls should appear and behave normally; the truncation note is additional inline text displayed alongside them.

### Toggle bar

A row of five equal-width pill toggle buttons across the top of the content area:

1. Syllables per word
2. Syllables per line
3. Words per line
4. Rhyme scheme
5. Alliteration

Active toggles are filled; inactive toggles are outlined. Clicking toggles the overlay on or off independently.

A brief "Analyzing…" status label appears below the toggle bar while data is loading.

### Lines

Each line renders in a three-column horizontal layout:

- **Left gutter** (narrow, right-aligned): shows per-line counts — syllable count, word count, or both — in small text. Only shown when the corresponding overlay is active.
- **Middle (main content)**: words are laid out horizontally with wrapping. Each word is a small vertical stack — the word itself on top, and its syllable count in smaller text directly below. Words that share an initial consonant with another word on the same line are given a highlighted background (alliteration overlay). Words wrap naturally.
- **Right edge** (narrow): a small badge showing the rhyme scheme letter (A, B, C…) for lines that rhyme with at least one other line. Each letter has a distinct filled background. Lines with no rhyme match show nothing.

Stanzas are separated by the same large vertical gap as in Write mode.

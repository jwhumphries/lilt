# UI Overhaul Design

## Context

Lilt's UI has a solid foundation — consistent CSS custom property tokens, clean Zustand stores, working DnD — but suffers from inconsistencies (hardcoded colors, duplicated styles, no dark mode) and needs a visual upgrade to feel production-ready. The goal is a "warm literary" aesthetic inspired by essay.app: typography-forward, generous whitespace, controls that fade when not needed.

## Approach: Design System First

Build a complete shared component library and token system before touching any pages. Then apply it across the app in phases.

---

## Phase 1: Design System

### 1.1 Token System Refactor

Register colors in Tailwind v4 `@theme` so components use `bg-primary` instead of `bg-[var(--color-primary)]`. Tokens are indirected through CSS custom properties on `[data-theme]` selectors.

**Light palette** (existing, refined):
| Token | Value | Purpose |
|-------|-------|---------|
| primary | #6d28d9 | Violet — main brand color |
| primary-hover | #5b21b6 | Darker violet for hover states |
| primary-light | #f5f3ff | Very light violet for backgrounds |
| accent | #0d9488 | Teal — secondary brand color |
| accent-hover | #0f766e | Darker teal for hover states |
| bg | #f8f7fa | Page background (warm off-white) |
| surface | #ffffff | Card/panel background |
| surface-hover | #f5f3ff | Card hover state |
| border | #e5e2eb | Borders and dividers |
| text | #2d2a3e | Primary text (dark violet-gray) |
| text-muted | #7c7891 | Secondary text |
| danger | #dc2626 | Error/destructive actions |
| danger-light | #fef2f2 | Error backgrounds |
| highlight | #fef3c7 | Alliteration/emphasis highlight |

**Dark palette** (new):
| Token | Value | Purpose |
|-------|-------|---------|
| primary | #a78bfa | Lighter violet for dark backgrounds |
| primary-hover | #c4b5fd | Even lighter on hover |
| primary-light | #2e1065 | Dark violet for subtle backgrounds |
| accent | #2dd4bf | Lighter teal for dark backgrounds |
| accent-hover | #5eead4 | Even lighter on hover |
| bg | #1a1625 | Dark plum page background |
| surface | #241f31 | Dark plum card background |
| surface-hover | #2e2841 | Card hover on dark |
| border | #3d3654 | Subtle violet-gray borders |
| text | #e8e4f0 | Light text on dark |
| text-muted | #9f97b3 | Muted text on dark |
| danger | #f87171 | Lighter red for dark |
| danger-light | #450a0a | Dark red background |
| highlight | #854d0e | Dark amber for highlights |

**Rationale**: Dark colors use violet-tinted darks (not cold grays) to maintain the warm literary feel.

### 1.2 Theme Switcher

Adapted from the therefore project's `useSyncExternalStore` pattern:
- `useTheme` hook — reads from localStorage, falls back to `prefers-color-scheme`
- Applies `data-theme="light"` or `data-theme="dark"` on `<html>`
- Cross-tab sync via `StorageEvent`
- `ThemeSwitcher` component — sun/moon `IconButton`, placed in dashboard header and editor ModeBar

### 1.3 Shared Components

All in `client/src/components/ui/`:

**Button** — 4 variants:
- `primary`: gradient (accent → primary), white text
- `secondary`: surface bg with border
- `ghost`: transparent, hover shows surface bg
- `danger`: danger color for destructive actions
- Props: `variant`, `size` (sm/md/lg), `loading`, `disabled`, `fullWidth`

**Input** — form input with label and error state:
- Surface bg, border, focus ring in primary
- Props: `label`, `error`, `hint`

**Card** — surface container:
- Props: `hoverable`, `padding` (sm/md/lg)

**IconButton** — circular icon-only button:
- Props: `icon`, `size`, `variant`, `aria-label`

**Badge** — small colored pill:
- Props: `color`, `children`

**Skeleton** — animated loading placeholder:
- Variants: `text`, `card`, `circle`

**Tooltip** — hover/focus tooltip for icon buttons:
- Props: `content`, `children`

---

## Phase 2: Foundation Fixes

### 2.1 Replace Hardcoded Colors

| Location | Issue | Fix |
|----------|-------|-----|
| `ProtectedRoute.tsx` | `bg-gray-50`, `text-gray-400` | Use `bg-bg`, `text-text-muted` |
| `AuthCallbackPage.tsx` | `bg-gray-50`, `text-gray-400` | Use `bg-bg`, `text-text-muted` |
| `AnalyzeMode.tsx` | 7 hardcoded rhyme hex colors | Theme-aware rhyme color palette |
| `AnalyzeLine.tsx` | `bg-yellow-100` alliteration | Use `bg-highlight` token |
| `AuthLayout.tsx` | Hardcoded `rgba()` in gradient blobs | Derive from tokens via `color-mix()` or alpha token variants |
| `AuthLayout.tsx` | Hardcoded card shadow | Theme-aware shadow token |

### 2.2 Apply Shared Components to Auth

- Replace duplicated input className strings (6 fields) with `Input` component
- Replace gradient button code with `Button primary`
- Add OAuth section to SignupPage (currently only on LoginPage)
- Add "Coming soon" tooltip to disabled OAuth buttons

### 2.3 Fix Loading States

- `ProtectedRoute`: centered spinner or Lilt wordmark with `Skeleton`
- `AuthCallbackPage`: same treatment
- Document list: 3-4 `Skeleton` cards
- Editor: `Skeleton` ModeBar + text lines

---

## Phase 3: Dashboard Redesign

### Layout
- Full-width header: "Lilt" wordmark (left), theme toggle + user display name + sign out `Button ghost` (right)
- Content: `max-w-5xl` centered
- "Your documents" heading in `font-display`

### Rich Document Cards
- Title in `font-display text-base` or `text-lg`
- Description preview: single line, truncated, muted text
- Tags: `Badge` pills with user-defined colors
- Metadata row: line count, word count, last updated (muted, small)
- Hover: border color shift + subtle shadow lift
- Delete: two-step confirm using `Button danger`

### Empty State
- Centered, decorative element (display font flourish)
- "No documents yet" + `Button primary` to create first

### Loading State
- 3-4 `Skeleton` cards matching card layout

---

## Phase 4: Editor Redesign

### ModeBar
- Left: back arrow `IconButton` + document title (editable inline, `font-display`)
- Center: mode switcher pill — active mode gets `primary` bg with white text
- Right: save status (animated fade) + theme toggle `IconButton`

### Write Mode — Warm Literary
- Maximum simplicity — text IS the interface
- Generous stanza spacing (`space-y-10`+)
- Stanza titles: small, muted, uppercase, wide tracking
- Lines: transparent textareas, `font-body`, `text-lg`/`text-xl`, `leading-relaxed`
- No visible borders or backgrounds on lines
- "Add stanza": ghost button at bottom, very subtle
- Stanza controls: hover-only, unobtrusive positioning

### Analyze Mode
- Same layout as Write mode — text stays in place
- Overlays appear around the text:
  - Syllable counts per word: small subscript below each word, muted
  - Line gutter (left): syllable + word counts, monospace, muted
  - Rhyme badges (right margin): letter in colored `Badge`, theme-aware palette
  - Alliteration: `highlight` token background
- Overlay toggle panel: pill toggles below ModeBar
- **Defaults changed**: only syllable counts + rhyme scheme ON initially (less overwhelming)

### Reorder Mode
- Lines become `Card` components with visible borders and drag handles
- Stanzas become grouped `Card` containers with own drag handle
- Drag handle: 6-dot grip icon, visible on hover (always visible on touch)
- Active drag: card lifts with shadow + slight scale
- Drop target: highlight line or gap indicator
- Existing DnD logic preserved — visual reskin only

---

## Files Affected

### New Files
- `client/src/components/ui/Button.tsx`
- `client/src/components/ui/Input.tsx`
- `client/src/components/ui/Card.tsx`
- `client/src/components/ui/IconButton.tsx`
- `client/src/components/ui/Badge.tsx`
- `client/src/components/ui/Skeleton.tsx`
- `client/src/components/ui/Tooltip.tsx`
- `client/src/components/ui/ThemeSwitcher.tsx`
- `client/src/hooks/useTheme.ts`

### Modified Files
- `client/src/index.css` — token system refactor + dark mode
- `client/src/components/AuthLayout.tsx` — theme tokens, shared components
- `client/src/pages/LoginPage.tsx` — shared Input/Button
- `client/src/pages/SignupPage.tsx` — shared Input/Button + OAuth section
- `client/src/pages/DocumentsPage.tsx` — dashboard redesign
- `client/src/pages/EditorPage.tsx` — loading skeleton
- `client/src/components/editor/ModeBar.tsx` — redesign + theme toggle
- `client/src/components/editor/WriteMode.tsx` — typography/spacing upgrade
- `client/src/components/editor/StanzaBlock.tsx` — warm literary styling
- `client/src/components/editor/LineEditor.tsx` — font size/leading upgrade
- `client/src/components/editor/ReorderMode.tsx` — card-based reskin
- `client/src/components/editor/SortableStanza.tsx` — Card component
- `client/src/components/editor/SortableLine.tsx` — Card component
- `client/src/components/editor/AnalyzeMode.tsx` — theme-aware rhyme colors
- `client/src/components/editor/AnalyzeLine.tsx` — highlight token, badge
- `client/src/components/editor/OverlayPanel.tsx` — Button component
- `client/src/components/ProtectedRoute.tsx` — theme tokens
- `client/src/pages/AuthCallbackPage.tsx` — theme tokens
- `client/src/store/analyzeStore.ts` — default overlays change

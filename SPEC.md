# Lilt: project specification

Lilt is a fast, plain editor for lyrics and poems. You type; syllables count
themselves and rhymes light up. Nothing else gets in the way.

This document is written so that an agent can take one task from section 13
and build it without further research. Where it names a value, use that value.
Items marked **(call)** were decided while writing, not by the owner; they can
change without redesign.

| Read this | For |
|---|---|
| `docs/design/mockup.html` | the approved look and the Reorder keys. Open it in a browser. Where it and this document differ, this document wins |
| `docs/reference/analysis.py` | the tested reference for every analysis rule |
| `docs/reference/vectors.json` | expected results; the TypeScript tests load this file |
| [app-base docs](https://github.com/jwhumphries/app-base/tree/main/docs) (`~/code/git/app-base/docs`) | stack, conventions, CI, deploys. `conventions.md` is binding |

## 1. Why, and what must stay true

Other editors are full of fluff. The first Lilt (Rails, in git history) became
clunky: Enter waited for a server round trip before the cursor moved, and each
line was its own text box, so the arrow keys, selection and undo stopped at
line edges.

Rules that win when features compete:

1. **Typing never waits.** No keystroke waits on the network, a worker or
   storage. Analysis of a keystroke finishes in the same frame.
2. **Every action has a key.** A feature that needs the mouse is not finished.
   The mouse must work just as smoothly.
3. **The document is one text.** Selection, undo and cursor movement cross
   lines and stanzas freely.
4. **No fluff.** No text formatting, onboarding, badges or popups. Rhyme is
   nearly the only colour on the page.

**Non-goals:** rich text, collaboration, public sharing, usernames, native
apps, offline accounts, languages other than English.

**Failure looks like:** visible lag while typing; a vim user reaching for the
mouse; losing any text.

## 2. Phases

| Phase | Result |
|---|---|
| 1 | The full editor with every overlay, vim, Reorder, scratchpad and commands. No login. One draft, kept in the browser |
| 2 | Accounts (email and password, passkeys), saved documents, tags, Documents page, backups |
| 3 | Google and GitHub sign-in, meter names, slant rhyme, target rhyme schemes, line notes, folders, export |
| 4 | AI suggestions, checked by the local analysis |

Writing without an account keeps working in every phase.

## 3. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **CodeMirror 6, documents as plain text** | Maintained vim plugin, undo, fast on long text. Lines have no permanent IDs, so line notes must be anchored by position and text | **Chosen by the owner** |
| Lexical, lines as objects | Closer to the first draft of this spec, but vim would be ours to write | Rejected |
| Hand-built text boxes | Full control; repeats the first version's problems | Rejected |

Also decided: pronunciations ship with the app instead of Datamuse plus a
`words` table; SQLite on one machine; app-base's `spa` flavor.

Checked in a throwaway page on 2026-12-30 (CodeMirror view 6.44.5, vim 6.4.0,
Chrome): `dap`, `{`, `}` and `u` act on stanzas; gutters work on both sides;
word marks can carry counts and dots; a full redraw of all marks in a 500-line
document costs 0.65 ms per keystroke; the dictionary unzips and indexes in
about 45 ms.

## 4. Stack and layout

Scaffold from app-base's `spa` flavor with `task new`. Versions come from the
template. Added packages, pinned exactly:

| Package | Version | Phase |
|---|---|---|
| `@codemirror/state` | 6.7.6 | 1 |
| `@codemirror/view` | 6.44.5 | 1 |
| `@codemirror/commands` | 6.11.2 | 1 |
| `@codemirror/language` | 6.13.1 | 1 (peer of vim) |
| `@codemirror/search` | 6.7.3 | 1 (peer of vim) |
| `@replit/codemirror-vim` | 6.4.0 | 1 |
| `@dnd-kit/core` / `@dnd-kit/sortable` | 6.3.1 / 10.0.0 | 1 |
| `@fontsource-variable/fraunces` / `lora` | 6.0.3 / 6.0.2 | 1 |
| `@simplewebauthn/browser` | 14.2.0 | 2 |

Do not add the `codemirror` bundle, a state library, `motion` or `animate.css`.

```
frontend/src/
  analysis/        pure functions; no React, DOM or CodeMirror imports
  dictionary/      client.ts
  editor/          CodeMirror extensions and EditorPane.tsx
  reorder/         ReorderPane.tsx, moves.ts
  commands/        registry.ts, CommandPalette.tsx, keys.ts
  storage/         draft.ts, settings.ts
  components/      BottomBar, Scratchpad, Layout, ErrorBoundary
  pages/           EditorPage; Phase 2 adds the account and document pages
  api/             fetch client and TanStack Query hooks
  assets/cmudict.txt.gz
```

Convention traps in this stack:

- `fetch` is allowed only in `src/api/`. The dictionary fetch lives in
  `src/api/dictionary.ts` and `dictionary/client.ts` imports it.
- No default exports; `interface` for object shapes; no enums.
- React Router wraps navigation in `startTransition`, which breaks view
  transitions. Use `<BrowserRouter useTransitions={false}>` with `flushSync`.
- happy-dom has no layout. Test analysis and `EditorState` logic directly;
  test views only for things that need no measurement.
- bun runs only in containers. Use `task check`, `task lint`, `task test`.

## 5. The document format

A document is a title, a content string and a scratchpad string. Content is
plain text with `\n` line ends. On load and paste, convert `\r\n` and `\r` to
`\n`. A title is one line: each run of line ends in it becomes a space. Limits:
title 200 characters, content 200,000 bytes of UTF-8, scratchpad 100,000 bytes,
description 2,000 characters, rhyme scheme 100, tag name 50, `clientKey` 100.
A character is a Unicode code point. Limits apply after line ends are converted.

A line is one of:

- **blank**: only whitespace;
- **heading**: its trimmed text matches `^\[[^\[\]]+\]$`, such as `[Chorus]`;
- **lyric**: anything else.

```ts
interface Stanza {
  heading: string | null; // text inside the brackets
  lines: string[];        // lyric lines, verbatim
  from: number;           // zero-based index of its first line in the document
}
function parseStanzas(content: string): Stanza[];
function serializeStanzas(stanzas: Stanza[]): string;
```

A stanza is a run of non-blank lines. A heading always starts a new stanza,
even with no blank line before it. A heading with no lyric lines under it is a
stanza with no lines. `serializeStanzas` writes the heading, then the lines,
with one blank line between stanzas and no trailing newline. Runs of blank
lines collapse only when Reorder changes something.

## 6. Analysis

Everything here is pure TypeScript in `src/analysis/`, and must match
`docs/reference/analysis.py`. When a rule below is unclear, the reference
decides. The tests load `vectors.json` and check every entry.

### 6.1 Words

Tokenise with
`/['’]?(?:[\p{L}\p{N}]\p{M}*)+(?:['’](?:[\p{L}\p{N}]\p{M}*)+)*['’]?/gu`. Combining
marks stay with their letter; the reference lacks that detail. Hyphens separate
words, so `heart-broken` is two. Keep each token's offsets for drawing.

Normalise for lookup: curly apostrophes to `'`, lower case, NFKD, drop
combining marks. `café` becomes `cafe`.

### 6.2 Pronunciations

Source: `cmusphinx/cmudict` at commit
`74790861f652b15e4ac49015a90074ad62a27690`, file `cmudict.dict`, SHA-256
`81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22`.
126,052 words, 9,114 alternates, BSD-style licence. Commit it gzipped as
`assets/cmudict.txt.gz` (about 915 KB) with its `LICENSE` beside it. Import it
with `?url` so it is hashed and cached forever. The server sends it as gzip
data with no `Content-Encoding`; `fetchDictionary` unzips it with
`DecompressionStream('gzip')`. Vite's dev server does set the header, so skip
the unzip when the bytes are not gzip.

File format: `word PH ON EMES`, alternates as `word(2) ...`, comments after
` #`. Vowel phonemes end in a stress digit: 1 primary, 2 secondary, 0 none.

```ts
type Source = 'dict' | 'derived' | 'guess' | 'unknown';
interface Pronunciation {
  source: Source;
  phones: string[][];       // every pronunciation; empty for guess and unknown
  syllables: number | null; // from phones[0]; null when unknown
}
```

Look up a normalised word in this order and stop at the first hit:

1. **Digits.** 1 to 4 digits: spell out (`24` is *twenty four*; 1100 to 1999
   as years, `1905` is *nineteen oh five*) and join the first pronunciations;
   `derived`. Any other token containing a digit is `unknown`.
2. **The word itself**, then without outer apostrophes; `dict`.
3. **`in'`**: look up the `ing` form and change the final `NG` to `N`.
4. **Suffixes**, in the order `'s s' ed ing es s er est ly ness less`: strip,
   then try the stem as is, plus `e`, with a doubled last letter undone, and
   with final `i` as `y`. Add the suffix's sounds; `derived`.
5. **Guess** the count from spelling; `guess`, with no sounds. The rules are
   `guess()` in the reference. They match the dictionary's count for 90.5% of
   its words and are within one for 99.7%.

A word's syllable count is the number of vowel phonemes in its first
pronunciation. Known limits: *fire* and *hour* count 2 and *every* counts 3.

### 6.3 Line counts

Syllables: the sum over the line's words. If any word is `unknown`, show the
number followed by `+`. Words: the token count. Headings and blank lines show
neither.

### 6.4 Rhyme

A pronunciation's **rhyme key** is its phonemes from the last vowel with
stress 1 or 2 to the end, digits removed. With no stressed vowel, start at the
last vowel.

Each stanza (section 5) is rhymed on its own. Take the last word of each of its
lyric lines, in order:

1. Its keys are the keys of all its pronunciations. A `guess` or `unknown`
   word's only key is `=` plus the word, so it rhymes only with itself.
2. If a key belongs to an existing group, join the group of the first such
   key, and remove that group's other keys. (Otherwise *live* would link
   *give* and *five*.) If not, start a group with all its keys.
3. Groups with two or more lines get letters A, B, C and so on, by first
   appearance in the stanza. After Z comes AA. Other lines get no letter.

Colours cycle through the six rhyme colours by group number, so letters and
colours both start again at each stanza. Rhyming across the whole document may
become an option later.

### 6.5 Alliteration

Within a line, skip function words (`FUNC` in the reference), words with no
sounds and words that start with a vowel. Words sharing the same first phoneme
are highlighted when there are two or more.

### 6.6 Stress and the iambic pattern

Each syllable has a cost for being read weak or strong:

| Syllable | Weak | Strong |
|---|---|---|
| Stress 1 in a word of 2+ syllables | 8 | 0 |
| Stress 0 in a word of 2+ syllables | 0 | 8 |
| Stress 2 in a word of 2+ syllables | 2 | 0 |
| One-syllable content word | 3 | 0 |
| One-syllable function word | 0 | 1 |
| Guessed word of 2+ syllables, or unknown | 0 | 0 |

One-syllable words need this table because the dictionary marks *I*, *shall*
and *to* as stressed. Find the cheapest reading with dynamic programming over
"last syllable was weak / strong": repeating the previous value costs 4 and
flags the repeated syllable; starting strong costs 2 and flags the first;
ending weak costs 1 and flags nothing. Ties go to the alternating choice, then
to ending strong.

Filled dot: strong. Hollow dot: weak. Rose ring: flagged, meaning the line
leaves the iambic pattern there.

### 6.7 Output and speed

```ts
interface WordAnalysis {
  from: number; to: number; // offsets in the line
  text: string;
  syllables: number | null; source: Source;
  alliterates: boolean;
  beats: Array<{strong: boolean; flagged: boolean}>;
}
interface LineAnalysis {
  kind: 'blank' | 'heading' | 'lyric';
  words: WordAnalysis[];
  syllables: number; approximate: boolean; // approximate: any unknown word
  rhyme: {letter: string; color: number} | null;
}
interface Lexicon { get(word: string): Pronunciation | undefined } // normalised word
function analyze(content: string, lexicon: Lexicon): LineAnalysis[];
```

Cache per-line results by line text, per lexicon, for lines whose words all
have an answer. Answers never change once given, so the cache needs no reset.
Rhyme groups are recomputed for every stanza on each change.
Budget: under 4 ms at the 95th percentile for one edit in a 500-line document.

Before the dictionary is ready the lexicon answers `undefined` for every word,
and there are no marks, rhymes or counts. `syllables === 0 && !approximate`
means the line has no counts to show: draw nothing in its gutter.

### 6.8 Loading the dictionary

Lookups are synchronous, so a half-typed word never makes counts or rhyme
colours blink. There is no worker.

```ts
function createDictionary(opts: {onReady: () => void; onError: () => void}): {
  lexicon: Lexicon;
  dispose(): void;
};
```

`createDictionary` fetches the file and builds the map of 6.2 on the main
thread, in slices of under 5 ms that yield between them, so typing during
start-up is never blocked. Until it is done, `lexicon.get` returns `undefined`
for every word. After that it answers every word at once and remembers the
answer.

`onReady` fires once, never from inside `createDictionary`. If the dictionary
fails to load, `onError` fires first, every word is a `guess`, the bottom bar
says "Rhymes unavailable. Reload to try again.", and typing is unaffected.
`dispose` stops the build and silences both callbacks.

## 7. Look

From therefore's Brodie theme. Copy these values.

| Token | Light | Dark |
|---|---|---|
| base-100 (page) | `oklch(99% 0.002 265)` | `oklch(15% 0.01 265)` |
| raised (blocks, dialogs) | `oklch(100% 0 0)` | `oklch(20% 0.012 265)` |
| wash (alliteration, pressed) | `oklch(95% 0.005 265)` | `oklch(25% 0.015 265)` |
| base-300 (rules) | `oklch(90% 0.01 265)` | `oklch(30% 0.015 265)` |
| base-content (ink) | `oklch(15% 0.01 265)` | `oklch(95% 0.005 265)` |
| muted | `oklch(47% 0.06 267)` | `oklch(66% 0.04 267)` |
| primary / its content | `oklch(45% 0.17 275)` / `oklch(98% 0.01 275)` | `oklch(55% 0.17 275)` / same |
| rhyme 1 violet | `oklch(45% 0.17 275)` | `oklch(74% 0.13 280)` |
| rhyme 2 amber | `oklch(50% 0.11 55)` | `oklch(76% 0.11 60)` |
| rhyme 3 teal | `oklch(46% 0.085 195)` | `oklch(77% 0.09 195)` |
| rhyme 4 rose (also flags) | `oklch(49% 0.17 0)` | `oklch(74% 0.14 0)` |
| rhyme 5 green | `oklch(45% 0.12 142)` | `oklch(76% 0.12 142)` |
| rhyme 6 blue | `oklch(46% 0.12 240)` | `oklch(76% 0.1 240)` |

Every text pair measured 4.8:1 or better. Define DaisyUI themes `lilt` and
`lilt-dark` with all radii `0rem`, `--border: 2px`, `--depth: 0`, `--noise: 0`.
No shadows, no gradients. The stored setting is `light`, `dark` or `system`;
apply it in `index.html` before first paint.

**Type.** Fraunces: titles, buttons, bar, dialogs. Lora: lyrics, counts,
scratchpad. Lyrics 21px (18px below 760px wide); headings 16px muted; counts
14px, or 12px under words; document title 24px weight 600. Numbers use
`lining-nums tabular-nums`. Rhyming words are weight 500 in their group colour.

**Line height** by overlay: 1.75 normally, 2.25 with word syllables or stress,
3 with both. Changing overlays must keep the cursor's line at the same height
on screen.

**Write layout.** A centred column of about 620px with a 62px left gutter. The
gutter holds the word count (dimmer), then the syllable count, right aligned,
22px from the text. Rhyme letters sit in a right gutter, bold, in their colour.
The title is a plain input above the text. Counts never move while typing.

**Bottom bar.** Always visible, 2px top rule across the window. Its contents
are centred and at most 1240px wide, or 1370px where the keys are spelled out
as Alt and Ctrl: room for one row. Left: the mode name, and for a document
"Saving" or "Saved" (9.4). Then the overlay toggles with their keys. Right:
Scratchpad, Reorder or Write, Commands. In vim, the mode name shows Normal,
Insert, Visual, Visual line, Visual block or Replace. Below 760px, hide key
hints and let the bar scroll sideways, with Commands, and in Reorder also
Write, pinned at its right. In Reorder the overlays give way to a hint: its
keys, or "Hold to drag." below 760px and on a coarse pointer. The mode name is
then Reorder, or Moving while something is held.

**Corner.** Top right, muted, with no bar behind it: Sign in or, signed in,
Documents. Hidden in zen.

**Motion.** Switching Write and Reorder: view transition, 12px slide and fade,
200ms. Changing pages: 30px, 350ms. Easing `cubic-bezier(0.4, 0, 0.2, 1)`; the
bar holds still (`view-transition-name`). The new screen is mounted under the
old one and focused before the transition starts, so keys pressed during it act
on the new screen; the transition only brings it to the top (`runTransition`).
Typing,
overlays and the palette do not animate. With `prefers-reduced-motion`,
nothing does.

## 8. Phase 1 behaviour

### 8.1 Write

CodeMirror extensions, in this order: vim (in a `Compartment`, first),
`history()`, `drawSelection()`, `EditorView.lineWrapping`,
`placeholder('Start writing')`, `keymap.of([...defaultKeymap,
...historyKeymap])`, the analysis field, overlay marks, both gutters. Spell
check on, autocorrect and autocapitalise off, `aria-label="Lyrics"`. App
keys are not CodeMirror's: one capturing `keydown` listener on `window` reads
them before any editor or vim does, which is what lets them win (8.3).

- **Analysis field.** A `StateField` holds `LineAnalysis[]`. It recomputes on
  document changes and on a `lexiconReady` effect sent from `onReady` (6.8).
  That effect must not enter undo history.
- **Marks.** One `Decoration.mark` per word, `position: relative` and never
  `inline-block`, which would break wrapping. The count is `::after` with
  `content: attr(data-syllables)`, prefixed `~` when guessed. Stress dots are
  `::before` with one `radial-gradient` per syllable centred at
  `(k + 0.5) / n` of the width. Counts and dots do not take pointer events.
- **Gutters.** `gutter({side: 'before'})` and `gutter({side: 'after'})` with
  `GutterMarker`s whose `eq` compares values.
- **Title.** Enter or Down moves into the text. Up on the first line of the
  text goes to the title. An empty title shows "Untitled".
- **Limits.** A change that would pass a limit (5) is refused whole, paste
  included, and the bar says so. Never add part of it.

### 8.2 Overlays

| Overlay | Key | Default |
|---|---|---|
| Rhyme (colour and letters) | Alt+1 | on |
| Line syllables | Alt+2 | on |
| Word syllables | Alt+3 | off |
| Words | Alt+4 | off |
| Alliteration | Alt+5 | off |
| Stress | Alt+6 | off |
| Zen: hide all, and the bar except the mode name and a save warning | Alt+0 | off |

Leaving zen restores the previous overlays. An overlay key pressed in zen
leaves it with that overlay on. Zen is not remembered. With vim on, the bar
shows vim's mode, in zen too. Below 760px and on a coarse pointer, zen keeps
one button, Leave zen. Overlays and zen belong to Write: in Reorder their keys
and commands do nothing, and zen is back on returning.

### 8.3 Keys

Match digits and letters used with Alt by `event.code`, because macOS Option
changes the character. Ignore them when `AltGraph` is active. `Mod` is Cmd on
macOS and Ctrl elsewhere.

| Key | Action |
|---|---|
| Mod+K | Commands |
| Mod+E | Switch Write and Reorder |
| Mod+/ | Show or hide the scratchpad; focus follows |
| Alt+S | Send the current line, or the selected lines, to the scratchpad; inside it, bring back |
| Alt+Up / Alt+Down | Move the line (CodeMirror default) |
| Mod+Z / Mod+Shift+Z | Undo / redo |

A key held down runs its command once. An open dialog blocks app keys. App
keys win over vim's. On Windows and Linux, vim users lose Ctrl+E and
Ctrl+K; everything else in vim is untouched.

### 8.4 Vim

A setting, off by default, changed from Commands ("Turn on vim keys") and
applied live without losing text, cursor or undo. Use the plugin unmodified,
with `drawSelection`. Read the mode from `getCM(view)` and its
`vim-mode-change` event (`{mode, subMode}`). Ex commands: `:w` saves now,
`:reorder`, `:zen`, `:scratch`, `:noh`. The scratchpad uses vim too.

The plugin loads the first time vim is on. Until it has, the editors are read
only and the bar says "Loading vim", so no command is typed as text. If it
fails to load, the editors work without it and the bar says so.

Required, because the plain-text format promises it: `dap`, `yap`, `{`, `}`,
`dd`, `p`, `.`, counts, visual line and `u` work on lyrics and stanzas.

### 8.5 Reorder

Shows stanzas as groups of line blocks, with rhyme colours and letters updated
live. The editor's state stays the only copy of the text: a drop or action
becomes one CodeMirror transaction, so undo in either mode covers both.
Opening Reorder selects the line the cursor was on; leaving puts the cursor on
the selected line and focuses the lyrics. Leaving with something held puts it
back. The lyrics stay mounted, hidden, underneath.

| Key | Action |
|---|---|
| Up / Down, K / J | Pick a line, crossing stanzas. While holding, move it |
| Left / H | Select the stanza |
| Right / L | Back to its lines |
| Enter | Grab, then drop |
| Escape | Put it back; with nothing held, return to Write |
| S | Send the line to the scratchpad |
| D | Duplicate the line or stanza, directly after it |
| X | Delete the line or stanza |
| R | Rename the stanza inline; an empty name removes the heading |
| O | New stanza after this one, ready to name |
| U / Mod+Shift+Z | Undo / redo |

A held line moving past the end of a stanza enters the next one: first
position going down, last going up. A stanza emptied this way keeps its
heading; with no heading it disappears on drop.

Mouse and touch: drag lines and stanzas with dnd-kit (mouse sensor, 5px;
touch sensor, 200ms hold; the pointer sensor would turn a swipe into a drag).
The selected item shows a small menu button with the same actions, plus move
up, move down and undo. The code loads on demand, fetched when the page is
idle; if it fails, Write stays and the bar says so. While something is held the
letters come from analysing the text as it would be. Announce moves in a live
region: "Line 3 of 4, Chorus".
`moves.ts` holds the pure functions over `Stanza[]`; test it on its own.

### 8.6 Scratchpad

A right panel, 290px, holding a second small CodeMirror with no overlays.
Sending moves lines: they leave the lyrics and are added at its end, one per
line. "Bring back" (Alt+S inside it) moves its current or selected lines below
the lyrics cursor. Blank lines are not carried over. If the receiving side is
full, neither side changes. Each side has its own undo. Sending opens the panel
without focusing it; below 760px the panel covers the page, so there sending
leaves it closed.

### 8.7 Commands

Every action in the app is one entry in `commands/registry.ts`; the palette,
bar, keys and ex commands all call it.

```ts
interface Command {
  id: string;              // 'reorder'
  label: string;           // in the shortcuts list, and the default elsewhere
  barLabel?: (app: AppContext) => string;
  title?: (app: AppContext) => string;   // in the palette: 'Back to writing'
  key?: string;            // 'Mod-e'
  ex?: {name: string; prefix: string};   // ':reorder'
  bar?: 'toggle' | 'action' | 'pinned' | 'choice' | 'corner'; // choice: by a message
  pressed?: (app: AppContext) => boolean;
  when?: (app: AppContext) => boolean;   // without it, always
  run: (app: AppContext) => void;
}
```

`AppContext` holds the editor controller and what is on screen: the dialog, the
scratchpad and the mode. Palette titles are fixed when it opens, so "Send line"
or "Bring back" follows where the focus was.

The palette is a `<dialog>` opened with `showModal()`: a filter box, Up and
Down, Enter, Escape. Match when every typed word is a substring of the title.
Closing returns focus to where it was. Phase 1 commands: each overlay, zen,
Reorder or Write, scratchpad, send line or bring back, new stanza, duplicate
stanza, vim on or off, light, dark, system theme, save now, copy all text,
start over (asks first),
keyboard shortcuts (a dialog listing the registry). Signed in, also Documents
and New document; these have no key, as no good one is free in every browser.
Start over is only for the browser draft. Signed out, "Sign in", and "Sign up"
while new accounts are open; signed in, "Settings" and "Sign out", and "Admin"
for the admin. When a save
met a 401, its own "Sign in" takes the place of that one.

### 8.8 Draft storage

`localStorage` keys: `lilt:draft` is `{v: 1, title, content, scratchpad,
updatedAt}`; `lilt:settings` is `{v: 1, theme, vim, overlays}`.

Save 300 ms after the last change, and at once on `pagehide` and when the page
is hidden. Validate on read; keep an unreadable draft under
`lilt:draft:corrupt` rather than discarding it. If saving throws, the bar says
"Not saved in this browser. Copy your text to keep it." If another tab saves,
load its text when this tab has no unsaved change; otherwise the last writer
wins. Loading it clears undo history, so undo cannot bring back text the other
tab has already replaced.

## 9. Phase 2: accounts and documents

### 9.1 Sign-in

Anyone can sign in with email and password, or a passkey. Google and GitHub
follow in Phase 3; their rules stay here because they shape the account model.

The reusable parts go into app-base as a Go module,
`github.com/jwhumphries/app-base/auth`, tagged `auth/vX.Y.Z` as `attest` is. It
holds no storage and no handlers:

```go
type Hasher struct{ /* argon2id, at most 2 hashes at once */ }
func (h *Hasher) Hash(ctx context.Context, password string) (string, error)
func (h *Hasher) Verify(ctx context.Context, password, hash string) (bool, error)
func NewToken() string
func HashToken(token string) string

type Identity struct {
	Provider, Subject, Email, Name string
	EmailVerified bool
}
type Provider interface { // Google and GitHub implement it
	Name() string
	AuthURL(state, nonce, verifier string) string
	Exchange(ctx context.Context, code, nonce, verifier string) (Identity, error)
}
```

plus a thin wrapper over `github.com/go-webauthn/webauthn` v0.18.2. The hash
limit matters: argon2id's defaults use 64 MB each and the machine has 512 MB.
BandWidth's `internal/auth` and `internal/mail` are the starting point.

| Provider | How |
|---|---|
| Google | `coreos/go-oidc` v3.22.0 and `golang.org/x/oauth2` v0.38.0, issuer `https://accounts.google.com`, scopes `openid email profile`, PKCE S256, nonce. Subject is `sub` |
| GitHub | OAuth app, scopes `read:user user:email`, PKCE S256. Subject is the numeric id from `GET /user`; email is the primary verified entry of `GET /user/emails` |

A provider with no client id configured is hidden.

**OAuth flow.** `/api/auth/oauth/:provider/start` stores state, nonce and
verifier in a 10-minute `HttpOnly`, `SameSite=Lax` cookie signed with
`LILT_COOKIE_KEY`, then redirects. The callback checks state, exchanges the
code, then:

1. A known (provider, subject): sign in.
2. Signed in already: link it to this account. If case 1 also applies and the
   identity belongs to someone else, change nothing and redirect to
   `/settings?error=already_linked`.
3. The provider's email is verified and matches a user whose email is
   verified: link and sign in.
4. It matches a user whose email is **not** verified: the provider has proved
   who owns the address. Remove every way in that existed before (password,
   passkeys, other identities, sessions, emailed tokens, ceremonies), mark
   the email verified, then link and sign in. This stops someone from
   registering another person's address in advance and keeping a way in.
   Documents stay.
5. No verified email: redirect to `/login?error=no_verified_email`.
6. Otherwise create the user.

Redirect targets are fixed paths; never redirect to a caller-supplied URL.

**Email and password.** At least 8 characters, at most 200. Emails are
trimmed and lower-cased. Signup sends a verification link, which lasts a day;
an unverified user can write, and sees one line in Settings. Only the newest
verification link works. Reset links last one hour and work once; confirming
one ends every session. It also proves who owns the address, so if the email
was unverified it becomes verified and the passkeys, identities, ceremonies and
other emailed tokens go, as in case 4 above. Setting a password, by reset or in
Settings, cancels an email change that waits for its link, since a thief may
have asked for it. Unknown addresses get the same answer in the same time: send mail in the background and verify against a dummy hash.
With no SMTP configured, email signup still works and reset is hidden.

**Passkeys.** Added in Settings after signing in. Require a resident key,
prefer user verification, exclude existing credentials. Sign in with
`BeginDiscoverableLogin` and `FinishPasskeyLogin`. The user handle is 64
random bytes per user, not the id. The browser calls
`startRegistration({optionsJSON})` and `startAuthentication({optionsJSON})`,
passing the server's `publicKey` object. The relying-party id is the host of
`LILT_BASE_URL`, which therefore cannot be an IP address. Ceremony data is
stored server-side for 5 minutes and used once, also when the finish fails; each
new ceremony deletes the expired ones, since anyone can start a sign-in. Update
the sign count and flags after each sign-in; reject on a clone warning, keep the
stored credential and log the passkey's id. Every refused sign-in gets the same
401. A user can have 20 passkeys. Names are trimmed, at most 100 characters; a
new passkey without one is called "Passkey".

A user must always keep one way in: refuse to remove the last of password,
passkey or linked provider with 409.

**Sessions.** `NewToken` in the cookie `lilt_session` (`HttpOnly`,
`SameSite=Lax`, `Secure` in production), SHA-256 in the database, 30 days,
renewed at most hourly. Two-factor codes are left out **(call)**: passkeys
cover it.

### 9.2 Schema

SQLite through GORM, in `internal/model`; only `internal/repository` imports
gorm. Every table has `id` as an integer primary key and `created_at` unless
noted. Foreign keys cascade on delete. Times are UTC.

**users**: `email` text unique not null; `email_verified_at` time null;
`display_name` text not null; `password_hash` text null; `webauthn_id` blob
unique not null; `updated_at`.

**identities**: `user_id` fk indexed; `provider` text; `subject` text; `email`
text. Unique (`provider`, `subject`).

**passkeys**: `user_id` fk indexed; `credential_id` blob unique; `name` text;
`data` blob (the library's `Credential` as JSON); `last_used_at` time null.

**sessions**: `token_hash` text unique; `user_id` fk indexed; `expires_at`
indexed.

**email_tokens**: `token_hash` text unique; `user_id` fk indexed; `purpose`
text (`verify`, `reset`); `email` text; `expires_at`; `used_at` null.

**ceremonies**: `token_hash` text unique; `user_id` null; `data` blob;
`expires_at` indexed.

**documents**: `user_id` fk; `title` text not null default ''; `description`
text not null default ''; `content` text not null default ''; `scratchpad` text
not null default ''; `rhyme_scheme` text not null default ''; `word_count` int;
`line_count` int; `revision` int not null default 1; `size` int, the bytes of
the four texts; `client_key` text null; `updated_at`. Indexes (`user_id`,
`updated_at` desc) and (`user_id`, `size`). Unique (`user_id`,
`client_key`) where not null.

**tags**: `user_id` fk; `name` text; `color` int null (1 to 6, a rhyme colour).
Unique (`user_id`, `lower(name)`).

**document_tags**: `document_id` fk, `tag_id` fk indexed; primary key both; no
`id`.

**site_days**: `day` text unique, a UTC day such as `2026-12-31`; `visits`,
`visitors`, `signups`, `bytes` written, all int. Kept for good.

**user_days**: `user_id` fk, `day` text, unique together; `saves` and `bytes`
int. A row means that the user was active that day. Deleted after 400 days.

**settings**: `name` text unique; `value` text. Holds the sign-up switch, and
`sizes_counted` once every document has its `size`. After a rollback to a version
without `size`, delete that row before upgrading again.

There are no `stanzas`, `lines` or `words` tables. Expression and partial
indexes are created with raw SQL after `AutoMigrate`, using `IF NOT EXISTS`. A
startup job deletes expired sessions, tokens and ceremonies, then daily.

The first draft's `username` is dropped **(call)**: nothing is public, so it
would only slow down sign-up.

### 9.3 API

JSON under `/api`. Errors are `{"message": "..."}`. Everything except the
`/api/auth` sign-in routes, `/api/features` and `/api/visit` needs a session,
else 401.
Another user's object is 404. CSRF is Echo's `Sec-Fetch-Site` check. Raise
`maxBodyBytes` to 1 MiB. Times are RFC 3339.

| Method and path | Body | Answer |
|---|---|---|
| GET `/api/features` | | 200 `{google, github, email, signups}` booleans; `email` means mail is on, `signups` that new accounts are allowed |
| POST `/api/auth/signup` | `{email, password, displayName}` | 201 User, signed in; 409 if taken; 403 while sign-ups are closed |
| POST `/api/auth/login` | `{email, password}` | 200 User; 401 |
| POST `/api/auth/logout` | | 204 |
| POST `/api/visit` | `{first}` | 204, always (9.7) |
| GET `/api/admin/stats` | | 200 Stats; 404 for all but the admin, as for the next two |
| GET `/api/admin/users` | | 200 UserUsage[] |
| PUT `/api/admin/signups` | `{open}` | 200 the sign-up state; 409 while the server's settings keep them closed |
| GET `/api/auth/oauth/:provider/start` | | 302 |
| GET `/api/auth/oauth/:provider/callback` | | 302 to `/documents` or `/login?error=code` |
| POST `/api/auth/passkey/begin` | | 200 `{token, publicKey}` |
| POST `/api/auth/passkey/finish?token=` | the browser's response | 200 User; 401 |
| POST `/api/auth/reset` | `{email}` | 204 whether or not it has an account; 422 if malformed; 404 when mail is off |
| POST `/api/auth/reset/confirm` | `{token, password}` | 204; 400 |
| POST `/api/auth/verify` | `{token}` | 204; 400; 409 if someone else has taken the new address |
| GET `/api/me` | | 200 User |
| PATCH `/api/me` | `{displayName?, email?}` | 200 User; with mail on, a new email takes effect when its link is opened, so a typo cannot hand the account to a stranger; with mail off it changes at once, unverified; 409 if taken |
| DELETE `/api/me` | `{confirm: <email>}` | 204, deletes everything |
| POST `/api/me/verify` | | 204, sends the link for the current email again; 409 if verified; 404 when mail is off |
| PUT `/api/me/password` | `{current?, password}` | 204; `current` needed if one is set, else 403; ends other sessions |
| DELETE `/api/me/password` | | 204; 409 if last way in |
| GET `/api/me/logins` | | 200 `{hasPassword, identities[], passkeys[]}` |
| DELETE `/api/me/identities/:id` | | 204; 409 |
| POST `/api/me/passkeys/begin` | | 200 `{token, publicKey}`; 409 at 20 passkeys |
| POST `/api/me/passkeys/finish?token=&name=` | the browser's response | 201 Passkey; 400 if the ceremony or response is refused; 409 if already added, or at 20 passkeys |
| PATCH, DELETE `/api/me/passkeys/:id` | `{name}` | 200 Passkey; 204; 409 if last way in |
| GET `/api/documents` | | 200 DocumentSummary[], newest first |
| POST `/api/documents` | `{title?, content?, scratchpad?, clientKey?}` | 201 Document; 200 with the existing one if `clientKey` repeats |
| GET `/api/documents/:id` | | 200 Document |
| PUT `/api/documents/:id/content` | `{title, content, scratchpad, revision}` | 200 `{revision, updatedAt}`; 409 Document |
| PATCH `/api/documents/:id` | `{description?, rhymeScheme?, tagIds?}` | 200 Document |
| DELETE `/api/documents/:id` | | 204 |
| POST `/api/documents/:id/duplicate` | | 201 Document |
| GET, POST `/api/tags` | `{name, color?}` | 200 Tag[]; 201 Tag; 409 |
| PATCH, DELETE `/api/tags/:id` | `{name?, color?}` | 200 Tag; 204 |

```ts
interface User { id: number; email: string; emailVerified: boolean; displayName: string; admin: boolean }
interface Tag { id: number; name: string; color: number | null }
interface DocumentSummary {
  id: number; title: string; description: string; tags: Tag[];
  wordCount: number; lineCount: number; createdAt: string; updatedAt: string;
}
interface Document extends DocumentSummary {
  content: string; scratchpad: string; rhymeScheme: string; revision: number;
}
interface Identity { id: number; createdAt: string; provider: string; email: string }
interface Passkey { id: number; createdAt: string; name: string; lastUsedAt: string | null }
```

A passkey finish reads at most 16 KB; more is 413.

Sign-in (both passkey routes too), signup, reset and verify share a rate limit
of 1 per second with a burst of 5 per IP, where an IPv6 /64 counts as one. The
signed-in routes that hash a password or send mail (PATCH `/api/me`, POST
`/api/me/verify`, PUT `/api/me/password`) share the same limit per user. The
routes for passkeys, linked accounts and removing the password share one of 1
per second with a burst of 30. Mail
has its own limit, a burst of 5 and then 1 per minute: per recipient for a
reset, which still answers 204 and drops the mail, and per user for POST
`/api/me/verify` and a PATCH `/api/me` that would send a link. Over a limit is
otherwise 429; invalid input is 422. Changes to documents and tags have a limit
of 2 per second with a burst of 30 per user. For limits on size see 9.7.

The content PUT updates `WHERE id = ? AND user_id = ? AND revision = ?` and adds
one; zero rows means 409 or 404. The server counts words and lyric lines with
the rules in 5 and 6.1; a shared fixture keeps Go and TypeScript in agreement.
Over-limit text is 422, as is a content PUT without all four fields. In a PATCH
an absent field stays as it is, and a tag's `color` of null clears it. Tag names
are trimmed and unique in any case.

### 9.4 Saving

When signed in, save 2 seconds after the last change, at most every 10 seconds
while typing, on hide and on leaving the document. `keepalive` is set whenever
the body is under 64 KB. One save runs at a time and is given up after 30
seconds. Retry after 2, 4, 8, then every 30 seconds, and at once when the
browser comes back online or the tab gets the focus. `storage/documentStore.ts`
does all of this; a document left with unsaved text goes on saving.

**Held text.** Until the server confirms, the text is also in `localStorage`
under `lilt:doc:<id>`: `{v: 1, userId, title, content, scratchpad, revision,
grewFrom}`. It is written 300 ms after a change, on blur, on hide and before
each save, and removed only when the server has exactly that text. `revision` is
the server's that the text grew from; `grewFrom` lists fingerprints (53-bit
hashes) of that revision's text and of each text sent since. On load it is
restored for the same user only.

**Newer revisions.** On 409, or on restoring held text based on another
revision, compare the server's text. If it is the same, or this text grew from
it, as after a save whose response was lost, take its revision and go on.
Otherwise it is a conflict. With nothing unsaved, just load the newer text.

**Conflict.** The text stays on screen and typing goes on, but nothing is
saved. The bar and the palette offer "Keep mine" (save over the newer revision)
and "Load the other version". Whichever is not kept first becomes a new
document titled `<title> (other copy)`, the title cut to fit 200 characters. If
that fails, nothing is replaced. If "Keep mine" meets a still newer revision, it
asks again.

**Tabs.** Tabs share the held text through storage events: a tab with nothing
unwritten shows what another tab wrote, and the tab that was typed in saves it.
A save is announced by storing the held text once more with `saved: true` and
the new revision, then removing it. A tab never writes over held text it has
not seen; it uses `lilt:doc:<id>:<random>` instead. Opening the document later
turns such leftovers into copies.

**The bar** shows "Saving" from the first change until all is saved and typing
has paused for 2 seconds, then "Saved". Otherwise it says what is wrong:
"Offline. Kept in this browser."; signed out (401), with "Sign in", staying on
the page; refused (422), with the server's reason, and no retry until the text
changes; not taken for now (429, 503), with the server's reason, and retried; deleted (404), with "Save as a new document". If the browser cannot
hold the text either, it says "Not saved in this browser. Copy your text to keep
it." and the browser asks before closing the tab.

### 9.5 Pages

| Path | Page |
|---|---|
| `/` | The browser draft when signed out; when signed in, the last opened document |
| `/documents` | Documents |
| `/documents/:id` | The editor |
| `/login`, `/signup`, `/reset`, `/reset/confirm`, `/verify` | Account pages |
| `/settings` | Name, email, password, passkeys, linked accounts, delete account |
| `/admin` | For the admin (9.7); for others, "Page not found" |

`/` always starts as the browser draft, so writing never waits for `/api/me`.
Only once the server names a user does it give way, to the last opened document
(`lilt:last`, `{userId, id}`), the newest one, or `/documents` when there are
none. While the server is unreachable it stays the draft. `/documents/:id` sends
someone signed out to `/login`, but never someone who is already writing there.

Signed in with a non-empty browser draft, `/` and `/documents` create a document
from it and open that. A random `clientKey` is saved in the draft first; it goes
when the draft's text changes. The draft is cleared once the server has its
text. What was typed during the create moves along as held text (9.4), with the
cursor. If anything fails, the draft stays.

**Documents** is a list, as in the mockup: title, tags, line count, updated.
Keys: J, K and arrows; Enter opens; N new; / filters by title and tag; T edits
tags; D duplicates; X deletes after a confirm; S opens Settings; W goes back to
writing (`/`). With none, it says "No documents yet. Press N to start one."

- Every key has a button in the bottom bar, and each row has a menu with Tags,
  Duplicate and Delete. The bar has no Commands here: those act on the editor.
- The filter matches when every typed word is in the title or a tag. While
  typing in it, Up, Down and Enter work on the list. Escape leaves it, and a
  second Escape clears it.
- The time is "Just now", "5 min ago", "3 hours ago" or "Yesterday", then a
  date such as "18 Dec", with the year if it is not this one.
- Tagging a document counts as a change, so it moves to the top.
- T opens a dialog to find or create a tag. Enter adds or removes the match.
  Down goes to the list, where E edits the name and colour and X deletes the
  tag everywhere, after saying how many documents have it.
- Only deleting a document and adding or removing a tag show before the server
  answers. If it refuses, they are undone and the page says so.

**Account pages** look like Documents, with a way back to writing in the bar.
Signed out, they are one centred column as wide as a form, a little above the
middle.
They are one lazy chunk, fetched when the browser is idle. Each is a plain
controlled form. Say what went wrong and what to do: one problem at a time, at
its field, which gets the focus. What was typed stays.

- `/api/features` hides what is off: sign-up links while new accounts are
  closed, reset and verification without mail. Nothing shows until it answers.
- `/verify` and `/reset/confirm` take the token out of the address at once and
  send it only when the button is pressed. Opening a link must do nothing: the
  address may have been used by somebody else.
- After signing in or up, go to `/`, which takes care of a browser draft.
  Someone signed in who opens `/login` or `/signup` goes there too.
- Settings says that a new email waits for its link only until the page is left:
  the API does not tell. It never sends the current address, which would cancel
  the change.
- Deleting the account asks for its email, and also removes its held text (9.4).

**Signing out** saves first and waits up to 1.5 seconds for that. If text is
still unsaved it asks; the held text then stays in the browser for the same
user. It ends at `/login`. If it fails, the page stays and says so.

**Changing user** empties the query cache except for `/api/features`. An answer
to a request from before the change is dropped (`api/cacheOwner.ts`).

### 9.6 Running it

Lilt lives at `https://lilt.jwhlabs.dev`; `LILT_BASE_URL` is that address in
production. Passkeys are bound to the hostname, so it must not change after
launch. The owner adds the Cloudflare DNS record.

Config, prefix `LILT_`: `BASE_URL`, `COOKIE_KEY` (32 random bytes, base64,
required when `SECURE_COOKIES` is true and Google or GitHub is set up), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SMTP_HOST`, `SMTP_PORT` (587),
`SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
`SIGNUPS_OPEN` (default false) lets the admin's switch (9.7) decide about new
accounts, by email or through a provider; without it there are none. Existing
users can always sign in. `ADMIN_EMAIL` names the admin (9.7); in production it
is a secret, because `fly.toml` is public.
Production mail goes through Resend: host `smtp.resend.com`, port 587, user
`resend`, the API key as password. `SMTP_FROM` may have a display name, as in
`Lilt <noreply@send.jwhlabs.dev>`. Mail is never sent without STARTTLS.
`CLIENT_IP_HEADER` names the header that holds the visitor's address, for the
rate limits: `Fly-Client-IP` on fly.io, which is right only while Cloudflare
does not proxy the site. `X-Forwarded-For` ends with the app's own address
there, so using it would put every visitor in one limit.

**Backups.** Litestream 0.5.21 or later copies the database to a Tigris bucket
continuously (`endpoint=fly.storage.tigris.dev`, `region=auto`) and restores
when the volume is empty. It wraps the server with `litestream replicate
-exec`; app-base's release image includes it (`litestreamDbVar` in
`dagger.toml`). **Do not set `SIGNUPS_OPEN` in production before a restore has
been tested.**

SQLite fits: the server sees only autosaves. The limit is one machine, so
deploys cause a short gap, which 9.4 hides. Before launch, load test 250 saves
per second.

### 9.7 Admin and limits

The reasons are in `docs/superpowers/specs/2026-12-31-admin-portal-design.md`.

**The admin** is the user whose confirmed email is `LILT_ADMIN_EMAIL`. Without
the setting there is none. `/admin` shows 30 days of visitors, visits and
sign-ups, how much is stored and written, usage per user, and the switch for new
accounts. No admin route sends a title or any other text of a document.

**Counting.** The browser posts `/api/visit` after loading, and again when the tab
is looked at on a new UTC day. `first` is true once a day per browser, which
remembers the day under `lilt:visit`. No address or identifier is stored. The
server adds visits up in memory and writes them every minute and on shutdown.
The admin's own are left out.

**Limits** are in `internal/repository/limits.go`.

| | Confirmed email | Not confirmed |
|---|---|---|
| Documents | 1,000 | 20 |
| Text stored | 10 MB | 1 MB |
| Written per UTC day | 300 MB | 30 MB |
| Tags | 200 | 200 |

For the whole site: 100 new accounts and 5 GB written per UTC day, and a
database of 700 MB. Each change counts as the size of its document, at least
8 KB, since the backup keeps whole pages of every change for a week. Without mail
everyone counts as confirmed.

At a limit on size (documents, text, database) only what adds text is refused.
At a limit on writing every save waits, also a shorter one. Deleting always
works. Documents, text and tags answer 422, writing 429 or, for the whole site,
503, a full database 503, and new accounts 403.

## 10. Phase 3

- **Meter names.** `meter()` in the reference: score each line against
  iambic, trochaic, anapestic and dactylic patterns at each starting offset (3
  extra for a non-zero offset) and show the cheapest, such as "iambic
  pentameter", for lines of 4 or more syllables. The Stress overlay gains a
  target pattern: automatic or one of the four. Known miss: "To be, or not to
  be, that is the question" reads as dactylic.
- **Slant rhyme.** `slant()` in the reference: same vowels with consonants
  from the same family (*time*, *mine*), or one trailing S, Z, T or D
  (*day*, *days*), tested from the last stressed vowel and from the last
  vowel. After perfect groups form, lines still alone may join by slant; show
  the letter in the colour with a dotted underline. Its own overlay, Alt+7,
  off by default.
- **Target scheme.** `rhyme_scheme` such as `ABAB`, letters A to Z, `X` for
  unrhymed. It repeats per stanza. A line that breaks it shows the expected
  letter in rose. Set from Commands.
- **Line notes.** Table `notes`: `document_id` fk, `body`, `line_index`,
  `line_text`, `detached` bool. Positions map through edits with
  `mapPos`; Reorder carries them along. On load, match by index and text, then
  by nearest equal text, else mark detached. Key Alt+N. GET, POST
  `/api/documents/:id/notes`; PATCH, DELETE `/api/notes/:id`.
- **Folders.** One level. Table `folders` (`user_id`, `name`);
  `documents.folder_id` null, set null on delete. CRUD at `/api/folders`.
- **Export.** Plain text download, and PDF through a print stylesheet and
  `window.print()`.

## 11. Phase 4

The model proposes; the local analysis checks. Suggestions that fail the
requested rhyme or syllable count are dropped before anyone sees them. Nothing
is inserted without a keypress, and text is sent only when asked for.

| Feature | Route | Notes |
|---|---|---|
| Rhymes for a word | none | From the dictionary, by rhyme key |
| Ranked rhymes | POST `/api/ai/rhymes` | Ranks up to 100 local candidates by fit with the text |
| Other versions of a line | POST `/api/ai/lines` | Asks for 12, shows up to 5 that pass |
| Finish the line | POST `/api/ai/complete` | Given a target syllable count |
| Mood and tone | POST `/api/ai/mood` | A short note on the whole text |

Use the Claude API from Go (`anthropic-sdk-go`), model `claude-sonnet-5-6` from
`LILT_AI_MODEL`, with `OutputConfig.Format` set to a JSON schema with
`additionalProperties: false` on every object. Check array and string lengths
in Go, since the schema cannot. Parse only when the stop reason is `end_turn`.
Table `ai_usage` (`user_id`, `day`, `requests`, unique together) limits each
user to `LILT_AI_DAILY_LIMIT` (50). With no key, the features are hidden. Read
the current Claude docs before building this. The owner confirms cost and
provider before Phase 4 starts.

## 12. Quality

- `task check` passes. New logic has tests; analysis passes every vector.
- Every feature is tried in a real browser, by keyboard alone and by mouse, in
  both themes, at 1280px and 390px wide.
- Visible focus everywhere; dialogs trap and return focus; text contrast 4.5:1.
- Initial JavaScript under 250 KB gzipped, which the server sends gzipped, with
  the vim plugin loaded only when vim is on, and not counting the dictionary,
  which loads after first paint.
- One commit per coherent change, subject of 80 characters or less, no body
  beyond attribution. Pull requests target `dev`, 300 words or less, and are
  pushed through the hook that `task setup` installs, so CI verifies the signed
  result instead of running the checks again.

## 13. Tasks

Each task owns the files named. Do not edit another task's files; ask instead.
The scaffold already contains every Phase 1 package, so no task changes
`package.json`. Tasks 1.2 and 1.5 are built together, as are 1.3 and 1.4.

### Phase 1

| # | Task | Owns | Needs | Done when |
|---|---|---|---|---|
| 1.1 | Scaffold: remove the Rails app, `task new` spa, attested pushes, CI | the repo | | `task check` passes; a push signs its tree; CI skips the checks |
| 1.2 | Theme, fonts, layout, bottom bar shell, view transitions (7) | `index.css`, `index.html`, `components/` except Scratchpad, `lib/transition.ts` | 1.1 | Matches the mockup in both themes |
| 1.3 | Analysis (5, 6.1 to 6.7) | `analysis/` | 1.1 | Every vector passes; speed budget measured |
| 1.4 | Dictionary asset and client (6.2, 6.8) | `dictionary/`, `assets/`, `api/dictionary.ts` | 1.1, `lookup` from 1.3 | Real words resolve in a browser; failure path works |
| 1.5 | Draft and settings storage (8.8), replacing the template's `useTheme` | `storage/`, `hooks/` | 1.1 | Survives reload, bad data and a full disk |
| 1.6 | Editor, overlays, gutters, vim (8.1 to 8.4) | `editor/`, `pages/EditorPage.tsx` | 1.2, 1.3, 1.4, 1.5 | Vim list in 8.4 tested; no lag at 500 lines |
| 1.7 | Commands and keys (8.3, 8.7) | `commands/` | 1.6 | Every action reachable by key and palette |
| 1.8 | Reorder (8.5) | `reorder/` | 1.6 | Every key and drag works; undo crosses modes |
| 1.9 | Scratchpad (8.6) | `components/Scratchpad.tsx` | 1.6 | Lines go both ways |
| 1.10 | Full pass over section 12 in a browser | anywhere | all | Section 12 holds; the draft is ready for the owner |

### Phase 2

| # | Task | Needs | Done when |
|---|---|---|---|
| 2.1 | app-base: `auth` module (9.1) | | Tagged; tests cover both providers with fakes |
| 2.2 | app-base: Litestream in the release image (9.6) | | An image replicates and restores |
| 2.3 | Schema and repositories (9.2) | 1.1 | Tests on real SQLite |
| 2.4 | Sessions, email sign-in, mail, `/api/me` | 2.1, 2.3 | Every row in 9.3 tested through the router |
| 2.6 | Passkeys | 2.4 | Works in Chrome and Safari |
| 2.7 | Documents and tags API | 2.3 | Conflict, ownership and limits tested |
| 2.8 | Account pages and Settings | 2.4, 2.6 | |
| 2.9 | Autosave, conflicts, draft adoption (9.4) | 2.7, 1.10 | No text lost offline, on 409 or on reload |
| 2.10 | Documents page and tags (9.5) | 2.7 | |
| 2.11 | Deploy, backup restore test, load test | all | A restore has been done for real |

### Phases 3 and 4

3.1 meter, 3.2 slant rhyme, 3.3 target scheme, 3.4 line notes, 3.5 folders,
3.6 export, 3.7 Google and GitHub sign-in (9.1; all six callback cases tested).
4.1 local rhymes, 4.2 AI client and limits, 4.3 lines and
completion, 4.4 mood. Each is described in sections 10 and 11; expand them
into tasks like the above when the phase begins.

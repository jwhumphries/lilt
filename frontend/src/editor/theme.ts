import {EditorView} from '@codemirror/view';

const ink = 'var(--color-base-content)';
const page = 'var(--color-base-100)';
const rose = 'var(--rhyme-4)';
const muted = 'var(--muted)';
const tint = 'color-mix(in oklab, var(--color-primary) 22%, transparent)';

/** Shared by the lyrics and the scratchpad. */
export const baseTheme = EditorView.theme({
  '&': {height: '100%', color: ink, '--rows': '1.75'},
  '&.cm-focused': {outline: 'none'},
  '.cm-scroller': {fontFamily: 'var(--font-body)', lineHeight: 'var(--rows)'},
  '.cm-content': {padding: '0', caretColor: ink},
  '.cm-line': {padding: '0'},
  '.cm-placeholder': {color: muted},
  '.cm-cursor': {borderLeft: `2px solid ${ink}`, marginLeft: '-1px'},
  // Above the text and see-through, so highlighted words show it too.
  '.cm-selectionLayer': {zIndex: '1 !important', pointerEvents: 'none'},
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    {background: tint},
  '&.cm-focused .cm-fat-cursor': {
    background: ink,
    color: `${page} !important`,
  },
  '&:not(.cm-focused) .cm-fat-cursor': {
    outline: `1px solid ${muted} !important`,
  },
  '.cm-searchMatch': {backgroundColor: tint},
  '.cm-panels': {backgroundColor: page, color: ink},
  '.cm-panels-bottom': {borderTop: '2px solid var(--color-base-300)'},
  '.cm-vim-panel': {
    padding: '7px 14px',
    fontFamily: 'var(--font-display)',
    fontSize: '14px',
  },
  '.cm-vim-panel input': {fontFamily: 'inherit', color: 'inherit'},
});

// Stops of the radial gradient that draws one syllable's dot.
const dots = {
  '--strong': `${ink} 3.2px, transparent 3.8px`,
  '--weak': `transparent 2.2px, ${muted} 2.7px 3.2px, transparent 3.7px`,
  '--flagged-strong': `${ink} 1.8px, transparent 2.3px 3px, ${rose} 3.5px 5.1px, transparent 5.6px`,
  '--flagged-weak': `transparent 2.5px, ${rose} 3px 5.1px, transparent 5.6px`,
};

const rhymeColors = Object.fromEntries(
  [1, 2, 3, 4, 5, 6].map(n => [
    `.cm-rhyme-${n}`,
    {color: `var(--rhyme-${n})`, fontWeight: '500'},
  ]),
);

/** The page around the lyrics scrolls as one, so vim's scrolling keys work. */
export const lyricsTheme = EditorView.theme({
  '&': {
    '--count-gutter': '62px',
    '--count-gap': '22px',
    '--letter-gutter': '44px',
    ...dots,
  },
  '&.cm-mark-rows-1': {'--rows': '2.25'},
  '&.cm-mark-rows-2': {'--rows': '3'},
  '.cm-scroller': {
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    overflowX: 'hidden',
    overflowY: 'auto',
    padding: '0 max(24px, (100% - 620px) / 2) 12vh',
    fontSize: '21px',
    cursor: 'text',
  },
  // Vim's zt and zz take the text's top for the scroller's, so the title
  // lies over padding at the top of the text instead of pushing it down.
  '.cm-page-header': {
    position: 'relative',
    zIndex: '1',
    top: '7vh',
    flex: '0 0 100%',
    height: '0',
    padding: '0 var(--letter-gutter) 0 var(--count-gutter)',
    lineHeight: '1.2',
  },
  '.cm-content': {
    flex: '1 1 0',
    minWidth: '0',
    minHeight: '0',
    paddingTop: 'calc(12vh + 29px)',
  },
  '.cm-heading': {fontSize: '16px', color: muted},

  '.cm-gutters': {
    height: 'auto',
    background: 'none',
    color: muted,
    border: 'none !important',
    zIndex: '0',
    cursor: 'text',
  },
  '.cm-gutter': {overflow: 'visible', minHeight: '0'},
  '.cm-count-gutter': {
    width: 'var(--count-gutter)',
    paddingRight: 'var(--count-gap)',
  },
  '.cm-rhyme-gutter': {width: 'var(--letter-gutter)'},
  '.cm-gutterElement': {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'baseline',
    whiteSpace: 'nowrap',
  },
  // A strut as tall as the lyrics puts the small numbers on their baseline.
  '.cm-gutterElement::before': {content: '"\\200b"'},
  '.cm-counts, .cm-letter': {
    fontSize: '14px',
    fontVariantNumeric: 'lining-nums tabular-nums',
  },
  '.cm-counts': {display: 'flex', gap: '10px'},
  '.cm-word-count': {opacity: '0.88'},
  '.cm-syllable-count': {
    position: 'relative',
    minWidth: '1.2em',
    textAlign: 'right',
  },
  // Outside the column, so the digits stay lined up.
  '.cm-approximate::after': {
    content: '"+"',
    position: 'absolute',
    left: '100%',
  },
  ...rhymeColors,
  '.cm-letter': {fontWeight: '700'},

  '.cm-word': {position: 'relative'},
  // Kerning stops at these boxes, such as between "r" and a comma. Keeping
  // them on every word means that showing counts or dots moves no letters.
  '.cm-word::before, .cm-word::after': {content: '""', position: 'absolute'},
  // Under the neighbouring text, so the wash does not cover a comma.
  '.cm-alliterates': {
    zIndex: '-1',
    background: 'var(--wash)',
    boxShadow: '0 0 0 3px var(--wash)',
  },
  '.cm-word.cm-counted::after': {
    content: 'attr(data-syllables)',
    top: '100%',
    left: '-10px',
    right: '-10px',
    font: '400 12px/1 var(--font-body)',
    fontVariantNumeric: 'lining-nums',
    textAlign: 'center',
    color: muted,
    pointerEvents: 'none',
  },
  '.cm-word.cm-stressed::before': {
    top: '-9px',
    left: '-6px',
    right: '-6px',
    height: '12px',
    backgroundImage: 'var(--beats)',
    pointerEvents: 'none',
  },

  '@media (width < 760px)': {
    '&': {
      '--count-gutter': '44px',
      '--count-gap': '12px',
      '--letter-gutter': '30px',
    },
    '.cm-scroller': {fontSize: '18px'},
  },
});

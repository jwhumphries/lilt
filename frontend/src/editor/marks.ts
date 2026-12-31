import {RangeSetBuilder} from '@codemirror/state';
import {Decoration, EditorView, ViewPlugin} from '@codemirror/view';
import type {DecorationSet, ViewUpdate} from '@codemirror/view';
import type {Beat, LineAnalysis, WordAnalysis} from '../analysis';
import {analysisField, overlaysField} from './analysis';
import type {Overlays} from './analysis';

const heading = Decoration.line({class: 'cm-heading'});

/** Colours, counts and dots for the words of the lines on screen. */
export const wordMarks = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    private stale = false;

    constructor(view: EditorView) {
      this.decorations = buildMarks(view);
    }

    update(update: ViewUpdate) {
      const {view, state, startState} = update;
      const changed =
        this.stale ||
        update.viewportChanged ||
        state.field(analysisField) !== startState.field(analysisField) ||
        state.field(overlaysField) !== startState.field(overlaysField);
      // Redrawing the word under an input method would end its composition.
      this.stale = changed && view.composing;
      if (this.stale) this.decorations = this.decorations.map(update.changes);
      else if (changed) this.decorations = buildMarks(view);
    }

    redrawIfStale(view: EditorView) {
      if (this.stale && !view.composing) view.dispatch({});
    }
  },
  {
    decorations: plugin => plugin.decorations,
    eventObservers: {
      compositionend(_event, view) {
        // CodeMirror reads the final text just after this event.
        setTimeout(() => this.redrawIfStale(view), 60);
      },
    },
  },
);

/** The line height leaves room for whatever sits above and below the words. */
export const markRoom = EditorView.editorAttributes.compute(
  [overlaysField],
  state => {
    const {wordSyllables, stress} = state.field(overlaysField);
    const rows = Number(wordSyllables) + Number(stress);
    return {class: `cm-mark-rows-${rows}`};
  },
);

function buildMarks(view: EditorView): DecorationSet {
  const {doc} = view.state;
  const analysis = view.state.field(analysisField);
  const overlays = view.state.field(overlaysField);
  const builder = new RangeSetBuilder<Decoration>();
  const last = doc.lineAt(view.viewport.to).number;
  for (let n = doc.lineAt(view.viewport.from).number; n <= last; n++) {
    const line = analysis[n - 1];
    if (!line) continue;
    const {from} = doc.line(n);
    if (line.kind === 'heading') builder.add(from, from, heading);
    for (const [i, word] of line.words.entries()) {
      const isLast = i === line.words.length - 1;
      const mark = wordMark(word, isLast ? line.rhyme : null, overlays);
      builder.add(from + word.from, from + word.to, mark);
    }
  }
  return builder.finish();
}

/** Every word is marked, whatever shows: see `.cm-word` in the theme. */
function wordMark(
  word: WordAnalysis,
  rhyme: LineAnalysis['rhyme'],
  overlays: Overlays,
): Decoration {
  const classes = ['cm-word'];
  const attributes: Record<string, string> = {};
  if (overlays.rhyme && rhyme) classes.push(`cm-rhyme-${rhyme.color}`);
  if (overlays.alliteration && word.alliterates) classes.push('cm-alliterates');
  if (overlays.wordSyllables && word.syllables) {
    classes.push('cm-counted');
    attributes['data-syllables'] =
      `${word.source === 'guess' ? '~' : ''}${word.syllables}`;
  }
  if (overlays.stress && word.beats.length > 0) {
    classes.push('cm-stressed');
    attributes.style = `--beats: ${beatDots(word.beats)}`;
  }
  return Decoration.mark({class: classes.join(' '), attributes});
}

/** One radial gradient per syllable. The theme defines the four dots. */
export function beatDots(beats: Beat[]): string {
  return beats
    .map(({strong, flagged}, k) => {
      const at = Number((((k + 0.5) / beats.length) * 100).toFixed(2));
      const dot = `--${flagged ? 'flagged-' : ''}${strong ? 'strong' : 'weak'}`;
      return `radial-gradient(circle at calc(6px + (100% - 12px) * ${at / 100}) 50%, var(${dot}))`;
    })
    .join(', ');
}

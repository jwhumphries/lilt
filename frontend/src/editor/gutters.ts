import type {Extension} from '@codemirror/state';
import {gutter, GutterMarker, gutters} from '@codemirror/view';
import type {EditorView, ViewUpdate} from '@codemirror/view';
import type {LineAnalysis} from '../analysis';
import {analysisField, hasCounts, overlaysField} from './analysis';
import type {Overlays} from './analysis';

class CountMarker extends GutterMarker {
  readonly words: number | null;
  readonly syllables: number | null;
  readonly approximate: boolean;

  constructor(line: LineAnalysis, overlays: Overlays) {
    super();
    this.words = overlays.words ? line.words.length : null;
    this.syllables = overlays.lineSyllables ? line.syllables : null;
    this.approximate = line.approximate;
  }

  override eq(other: CountMarker) {
    return (
      other.words === this.words &&
      other.syllables === this.syllables &&
      other.approximate === this.approximate
    );
  }

  override toDOM() {
    const dom = cell('cm-counts', '');
    if (this.words !== null) dom.append(cell('cm-word-count', this.words));
    if (this.syllables !== null) {
      const syllables = cell('cm-syllable-count', this.syllables);
      syllables.classList.toggle('cm-approximate', this.approximate);
      dom.append(syllables);
    }
    return dom;
  }
}

class RhymeMarker extends GutterMarker {
  readonly letter: string;
  readonly color: number;

  constructor(letter: string, color: number) {
    super();
    this.letter = letter;
    this.color = color;
  }

  override eq(other: RhymeMarker) {
    return other.letter === this.letter && other.color === this.color;
  }

  override toDOM() {
    return cell(`cm-letter cm-rhyme-${this.color}`, this.letter);
  }
}

function cell(className: string, text: string | number) {
  const dom = document.createElement('span');
  dom.className = className;
  dom.textContent = String(text);
  return dom;
}

/** Counts on the left, rhyme letters on the right. Their widths never change. */
export const lineGutters: Extension = [
  gutters({fixed: false}),
  gutter({
    class: 'cm-count-gutter',
    side: 'before',
    lineMarker: (view, block) => {
      const line = lineAt(view, block.from);
      const overlays = view.state.field(overlaysField);
      const shown = overlays.words || overlays.lineSyllables;
      if (!shown || !line || !hasCounts(line)) return null;
      return new CountMarker(line, overlays);
    },
    lineMarkerChange: markersChanged,
  }),
  gutter({
    class: 'cm-rhyme-gutter',
    side: 'after',
    lineMarker: (view, block) => {
      const rhyme = lineAt(view, block.from)?.rhyme;
      if (!rhyme || !view.state.field(overlaysField).rhyme) return null;
      return new RhymeMarker(rhyme.letter, rhyme.color);
    },
    lineMarkerChange: markersChanged,
  }),
];

function lineAt(view: EditorView, pos: number): LineAnalysis | undefined {
  const {doc} = view.state;
  return view.state.field(analysisField)[doc.lineAt(pos).number - 1];
}

function markersChanged({state, startState}: ViewUpdate) {
  return (
    state.field(analysisField) !== startState.field(analysisField) ||
    state.field(overlaysField) !== startState.field(overlaysField)
  );
}

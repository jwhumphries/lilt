import {StateEffect, StateField} from '@codemirror/state';
import type {EditorState} from '@codemirror/state';
import {analyze} from '../analysis';
import type {Lexicon, LineAnalysis} from '../analysis';
import type {Settings} from '../storage/settings';

export type Overlays = Settings['overlays'];

export const lexiconReady = StateEffect.define();
export const setOverlays = StateEffect.define<Overlays>();

export const noOverlays: Overlays = {
  rhyme: false,
  lineSyllables: false,
  wordSyllables: false,
  words: false,
  alliteration: false,
  stress: false,
};

export const overlaysField = StateField.define<Overlays>({
  create: () => noOverlays,
  update: (value, tr) =>
    tr.effects.findLast(effect => effect.is(setOverlays))?.value ?? value,
});

export const lexiconField = StateField.define<Lexicon>({
  create: () => ({get: () => undefined}),
  update: value => value,
});

/** One entry per line of the document, always in step with the text. */
export const analysisField = StateField.define<LineAnalysis[]>({
  create: state => analyzeState(state),
  update: (value, tr) =>
    tr.docChanged || tr.effects.some(effect => effect.is(lexiconReady))
      ? analyzeState(tr.state)
      : value,
});

function analyzeState(state: EditorState) {
  return analyze(state.doc.toString(), state.field(lexiconField));
}

/** False before the dictionary answers, and for lines without words. */
export function hasCounts(line: LineAnalysis): boolean {
  return line.syllables > 0 || line.approximate;
}

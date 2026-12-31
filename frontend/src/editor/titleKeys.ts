import {Prec} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {EditorView} from '@codemirror/view';
import {vimIsBusy} from './vim';

/** Up on the top row of the text goes to the title, in vim too. */
export function upToTitle(focusTitle: () => boolean): Extension {
  // A plain keymap would run after vim has moved the cursor.
  return Prec.high(
    EditorView.domEventHandlers({
      keydown: (event, view) =>
        event.key === 'ArrowUp' &&
        !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) &&
        onTopRow(view) &&
        !vimIsBusy(view) &&
        focusTitle(),
    }),
  );
}

function onTopRow(view: EditorView): boolean {
  const {ranges, main} = view.state.selection;
  if (ranges.length > 1 || !main.empty) return false;
  if (main.head > view.state.doc.line(1).to) return false;
  const cursor = view.coordsAtPos(main.head, main.assoc < 0 ? -1 : 1);
  const top = view.coordsAtPos(0, 1);
  return !cursor || !top || cursor.top - top.top < view.defaultLineHeight / 2;
}

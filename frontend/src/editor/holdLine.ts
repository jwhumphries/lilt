import type {EditorView} from '@codemirror/view';

/**
 * Runs a change that alters line heights, and scrolls so that the cursor's
 * line stays where it was on screen, or the top line when the cursor is
 * out of sight. All in one frame.
 */
export function holdLine(view: EditorView, change: () => void) {
  const {scrollDOM} = view;
  const box = scrollDOM.getBoundingClientRect();
  if (box.height === 0) {
    change();
    return;
  }

  const {head} = view.state.selection.main;
  const cursor = view.coordsAtPos(head);
  const cursorShows =
    cursor !== null && cursor.bottom > box.top && cursor.top < box.bottom;
  const pos = cursorShows
    ? head
    : view.lineBlockAtHeight(box.top - view.documentTop).from;
  const before = view.coordsAtPos(pos)?.top;
  change();
  if (before === undefined) return;

  scrollDOM.style.paddingBottom = '';
  // Each scroll can bring in lines whose height was only an estimate.
  for (let i = 0; i < 8; i++) {
    const after = view.coordsAtPos(pos)?.top;
    if (after === undefined) return;
    const shift = after - before;
    if (Math.abs(shift) < 0.26) return;
    const top = scrollDOM.scrollTop + shift;
    const missing = top - (scrollDOM.scrollHeight - scrollDOM.clientHeight);
    if (missing > 0) {
      const padding = parseFloat(getComputedStyle(scrollDOM).paddingBottom);
      scrollDOM.style.paddingBottom = `${padding + missing}px`;
    }
    scrollDOM.scrollTop = top;
    // Makes the next reading measure the lines that came into view.
    view.requestMeasure();
  }
}

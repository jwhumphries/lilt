import {EditorSelection} from '@codemirror/state';
import {ViewPlugin} from '@codemirror/view';

/** The margins, gutters and empty space around the text act as text. */
export const pageMouse = ViewPlugin.define(view => {
  const {scrollDOM, contentDOM} = view;
  const {defaultView} = scrollDOM.ownerDocument;
  let stopDrag = () => {};

  function onMouseDown(event: MouseEvent) {
    if (event.button !== 0 || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (contentDOM.contains(target) || target.closest('input, button')) return;
    // A press on the scrollbar has to scroll.
    if (event.offsetX >= scrollDOM.clientWidth && target === scrollDOM) return;
    event.preventDefault();
    stopDrag();
    const start = view.posAtCoords(event, false);
    const {main} = view.state.selection;
    const anchor = event.shiftKey ? main.anchor : start;
    select(anchor, start);
    view.focus();

    const onMove = (move: MouseEvent) => {
      if (move.buttons === 0) stopDrag();
      else select(anchor, view.posAtCoords(move, false));
    };
    stopDrag = () => {
      defaultView?.removeEventListener('mousemove', onMove);
      defaultView?.removeEventListener('mouseup', stopDrag);
    };
    defaultView?.addEventListener('mousemove', onMove);
    defaultView?.addEventListener('mouseup', stopDrag);
  }

  function select(anchor: number, head: number) {
    view.dispatch({
      selection: EditorSelection.single(anchor, head),
      userEvent: 'select.pointer',
    });
  }

  scrollDOM.addEventListener('mousedown', onMouseDown);
  return {
    destroy() {
      stopDrag();
      scrollDOM.removeEventListener('mousedown', onMouseDown);
    },
  };
});

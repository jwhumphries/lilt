import {EditorView} from '@codemirror/view';

/** Scrolling to the first line, as vim's gg does, brings the title along. */
export const showTitle = EditorView.coveredMargins.of(view => {
  const {doc, selection} = view.state;
  if (selection.main.head > doc.line(1).to) return null;
  const {top} = view.scrollDOM.getBoundingClientRect();
  return {top: top + view.documentPadding.top, elt: view.contentDOM};
});

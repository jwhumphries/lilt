import {duplicateStanza, newStanza} from '../reorder/moves';
import type {AppContext} from './app';

/** In Write, the new name is selected, ready to type over. */
export function addStanza({view, editor, reorder}: AppContext) {
  if (view.screen === 'reorder') {
    reorder?.addStanza();
    return;
  }
  const {content, selection} = newStanza(editor.content, editor.cursorLine);
  editor.replaceContent(content, {selection, userEvent: 'input'});
  editor.focus();
}

export function copyStanza({editor}: AppContext) {
  const {content, selection} = duplicateStanza(
    editor.content,
    editor.cursorLine,
  );
  if (content === editor.content) return;
  editor.replaceContent(content, {selection, userEvent: 'input'});
}

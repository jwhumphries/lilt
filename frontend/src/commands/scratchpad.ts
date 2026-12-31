import {flushSync} from 'react-dom';
import {
  bringBack,
  scratchpadFor,
  sendLine,
  sendLines,
} from '../components/scratchpadLines';
import {isNarrow} from '../lib/narrow';
import type {AppContext} from './app';
import {focusScreen} from './screens';

/** The focus follows: into the panel, and back to the screen beside it. */
export function toggleScratchpad(app: AppContext) {
  const scratchpad = !app.view.scratchpad;
  // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- only what is on the page can take the focus
  flushSync(() => app.show({scratchpad}));
  if (scratchpad) scratchpadFor(app.editor).focus();
  else focusScreen(app);
}

/** Whether `moveLines` brings lines back, rather than sending them. */
export function inScratchpad({editor}: AppContext): boolean {
  return scratchpadFor(editor).hasFocus;
}

export function moveLines(app: AppContext) {
  if (inScratchpad(app)) bringBack(app.editor);
  else if (app.view.screen === 'reorder') app.reorder?.send();
  else if (sendLines(app.editor)) showSent(app);
}

/** `line` is zero-based. */
export function sendFromReorder(app: AppContext, line: number) {
  if (sendLine(app.editor, line)) showSent(app);
}

function showSent(app: AppContext) {
  if (app.view.scratchpad) return;
  // On a narrow page the panel would cover the lyrics.
  if (isNarrow()) app.editor.notify('Sent to the scratchpad.');
  else app.show({scratchpad: true});
}

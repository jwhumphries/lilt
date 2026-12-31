import {flushSync} from 'react-dom';
import {
  bringBack,
  scratchpadFor,
  sendLines,
} from '../components/scratchpadLines';
import type {AppContext} from './app';

/** The focus follows: into the panel, and back to the lyrics. */
export function toggleScratchpad(app: AppContext) {
  const scratchpad = !app.view.scratchpad;
  // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- only what is on the page can take the focus
  flushSync(() => app.show({scratchpad}));
  if (scratchpad) scratchpadFor(app.editor).focus();
  else app.editor.focus();
}

/** Whether `moveLines` brings lines back, rather than sending them. */
export function inScratchpad({editor}: AppContext): boolean {
  return scratchpadFor(editor).hasFocus;
}

export function moveLines(app: AppContext) {
  if (inScratchpad(app)) {
    bringBack(app.editor);
    return;
  }
  if (!sendLines(app.editor) || app.view.scratchpad) return;
  // On a narrow page the panel would cover the lyrics.
  if (window.matchMedia('(max-width: 759px)').matches) {
    app.editor.notify('Sent to the scratchpad.');
  } else {
    app.show({scratchpad: true});
  }
}

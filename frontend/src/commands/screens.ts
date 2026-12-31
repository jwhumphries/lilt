import {flushSync} from 'react-dom';
import {isNarrow} from '../lib/narrow';
import {runTransition} from '../lib/transition';
import type {AppContext, Screen} from './app';

export async function loadReorder(app: AppContext) {
  app.Reorder ??= (await import('../reorder/Reorder')).Reorder;
}

export function toggleReorder(app: AppContext) {
  if (app.view.screen === 'reorder') switchTo(app, 'write');
  else if (app.Reorder) switchTo(app, 'reorder');
  else void switchOnceLoaded(app);
}

export function focusScreen({view, editor, reorder}: AppContext) {
  if (view.screen === 'write') editor.focus();
  else reorder?.focus();
}

async function switchOnceLoaded(app: AppContext) {
  const {content} = app.editor;
  try {
    await loadReorder(app);
  } catch {
    app.editor.notify('Reorder unavailable. Reload to try again.');
    return;
  }
  // Someone who went on writing must not type into Reorder.
  if (app.editor.content === content) switchTo(app, 'reorder');
}

function switchTo(app: AppContext, screen: Screen) {
  // On a narrow page the panel would cover the new screen.
  const scratchpad = app.view.scratchpad && !isNarrow();
  runTransition({
    kind: 'mode',
    // The new screen starts under the old one, and has the keys from here on.
    now: () => {
      // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- only what is on the page can take the focus
      flushSync(() => app.show({screen, scratchpad}));
      focusScreen(app);
    },
    render: () => app.show({shown: app.view.screen}),
  });
}

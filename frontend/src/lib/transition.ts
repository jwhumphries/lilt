import {flushSync} from 'react-dom';

export type TransitionKind = 'mode' | 'page';

interface TransitionOptions {
  // 'mode' switches Write and Reorder; 'page' changes the route.
  kind: TransitionKind;
  // Runs at once. Set what key handlers read here (a ref, not React state).
  now?: () => void;
  // Runs once the browser has captured the old screen. Set React state here.
  render: () => void;
}

export function runTransition({kind, now, render}: TransitionOptions) {
  now?.();

  if (!('startViewTransition' in document) || prefersReducedMotion()) {
    render();
    return;
  }

  document.documentElement.dataset.transition = kind;
  const transition = document.startViewTransition(() => {
    // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- the new screen must be in the DOM before the browser captures it
    flushSync(render);
  });
  // Rejects when a newer transition replaces this one; render still runs.
  transition.ready.catch(() => {});
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

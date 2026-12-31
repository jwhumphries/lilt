/** `held` by the keys, `dragged` by the pointer. */
export type ItemState = 'idle' | 'selected' | 'held' | 'dragged';

/** The selected item's border is what shows its focus. */
export const itemClass =
  'cursor-grab scroll-my-6 outline-none select-none [-webkit-touch-callout:none]';

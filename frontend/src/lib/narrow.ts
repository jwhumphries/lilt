/** Matches the `narrow:` variant in index.css. */
export function isNarrow(): boolean {
  return window.matchMedia('(max-width: 759px)').matches;
}

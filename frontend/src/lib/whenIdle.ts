/** Runs once the browser has nothing better to do. Returns a cancel. */
export function whenIdle(run: () => void): () => void {
  // Safari may not have it.
  if (!('requestIdleCallback' in window)) {
    const timer = setTimeout(run, 1000);
    return () => clearTimeout(timer);
  }
  const id = requestIdleCallback(run);
  return () => cancelIdleCallback(id);
}

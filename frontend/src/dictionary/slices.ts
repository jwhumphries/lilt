const SLICE_MS = 3;

/**
 * Returns a function to await between small steps of long work. It gives the
 * main thread back whenever the current slice is used up.
 */
export function createSlicer(): () => Promise<void> | undefined {
  let sliceEnd = performance.now() + SLICE_MS;
  return () => {
    if (performance.now() < sliceEnd) return undefined;
    return new Promise(resolve => {
      setTimeout(() => {
        sliceEnd = performance.now() + SLICE_MS;
        resolve();
      });
    });
  };
}

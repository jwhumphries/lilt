let last: number | null = null;

/** The document to select when the list opens again. */
export function lastDocument(): number | null {
  return last;
}

export function rememberDocument(id: number | null) {
  last = id;
}

import type * as accountPages from './accountPages';

export type AccountPages = typeof accountPages;

let pages: AccountPages | null = null;

/** The pages, if they have been loaded. */
export function loadedAccountPages() {
  return pages;
}

export async function loadAccountPages() {
  pages ??= await import('./accountPages');
  return pages;
}

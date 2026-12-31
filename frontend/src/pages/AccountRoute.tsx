import {useEffect, useState} from 'react';
import {LoadProblem} from '../components/documents/LoadProblem';
import {loadAccountPages, loadedAccountPages} from './loadAccountPages';
import type {AccountPages} from './loadAccountPages';

/**
 * Loads the account pages when first needed. `React.lazy` would show its
 * fallback for a moment even when they are there already.
 */
export function AccountRoute({page}: {page: keyof AccountPages}) {
  const [pages, setPages] = useState(loadedAccountPages);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    if (!pages && !error) loadAccountPages().then(setPages, setError);
  }, [pages, error]);

  if (pages) {
    const Page = pages[page];
    return <Page />;
  }
  return (
    <div className="page">
      {error !== null && (
        <LoadProblem
          what="This page did not load."
          error={error}
          onRetry={() => window.location.reload()}
        />
      )}
    </div>
  );
}

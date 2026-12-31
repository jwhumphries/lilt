import {useEffect} from 'react';
import {createDocument, useDocumentCache} from '../api/document';
import type {AppContext} from '../commands/app';
import {usePageNavigate} from './usePageNavigate';

/** Lets commands leave the page. */
export function useAppNavigation(app: AppContext, signedIn: boolean) {
  const open = usePageNavigate();
  const cache = useDocumentCache();

  useEffect(() => {
    app.attachNavigation({
      signedIn,
      open,
      createDocument: async clientKey => {
        const document = await createDocument({clientKey});
        cache.created(document);
        return document;
      },
    });
  });
}

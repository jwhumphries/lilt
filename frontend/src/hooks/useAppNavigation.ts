import {useEffect} from 'react';
import {useFeatures, useSignOut} from '../api/account';
import {createDocument, useDocumentCache} from '../api/document';
import {useMe} from '../api/me';
import type {AppContext} from '../commands/app';
import {usePageNavigate} from './usePageNavigate';

/** Lets commands leave the page. */
export function useAppNavigation(app: AppContext, signedIn: boolean) {
  const open = usePageNavigate();
  const cache = useDocumentCache();
  const {data: user} = useMe();
  const {data: features} = useFeatures({enabled: user === null});
  const {mutateAsync: signOut} = useSignOut();

  useEffect(() => {
    app.attachNavigation({
      signedIn,
      user,
      signups: features?.signups ?? false,
      signOut: () => signOut(),
      open,
      createDocument: async clientKey => {
        const document = await createDocument({clientKey});
        cache.created(document);
        return document;
      },
    });
  });
}

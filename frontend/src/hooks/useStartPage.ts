import {useEffect, useEffectEvent, useState} from 'react';
import {ApiError} from '../api/client';
import {
  isPassing,
  isStatus,
  useDocumentCache,
  waitReason,
} from '../api/document';
import type {Document, DocumentSummary} from '../api/types';
import {adoptDraft, DraftNotStoredError} from '../storage/adoptDraft';
import {lastOpened} from '../storage/lastOpened';

const retryDelays = [2000, 4000, 8000, 30_000];

interface StartPageOptions {
  /** Null while nobody is known to be signed in. */
  userId: number | null;
  flush: () => boolean;
  /** Called in the same turn as the draft is cleared. */
  onOpen: (path: string) => void;
  /** Without it, only a draft opens anything. */
  openLast?: boolean;
}

/**
 * Turns the browser draft into a document once someone is signed in, and opens
 * it. Returns what to tell the writer while that does not work.
 */
export function useStartPage({
  userId,
  flush,
  onOpen,
  openLast = false,
}: StartPageOptions): string | undefined {
  const cache = useDocumentCache();
  const [problem, setProblem] = useState<string>();
  const adopted = useEffectEvent((document: Document) => {
    cache.created(document);
  });
  const list = useEffectEvent(() => cache.list());
  const signedOut = useEffectEvent(() => cache.signedOut());
  const open = useEffectEvent((path: string) => onOpen(path));
  const store = useEffectEvent(() => flush());

  useEffect(() => {
    if (userId === null) return undefined;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function run(failures: number) {
      try {
        const path = await findPath(userId!);
        if (path && !stopped) open(path);
      } catch (error) {
        if (stopped) return;
        if (isStatus(error, 401)) signedOut();
        else if (isPassing(error) && !(error instanceof DraftNotStoredError)) {
          setProblem(passing(error));
          timer = setTimeout(
            () => void run(failures + 1),
            retryDelays[Math.min(failures, 3)],
          );
        } else {
          setProblem(refused(error));
        }
      }
    }

    async function findPath(user: number): Promise<string | null> {
      const path = await adopt(user);
      if (path || !openLast) return path;
      const documents = await list();
      // Writing may have started while the list was on its way.
      return (await adopt(user)) ?? lastPath(documents, user);
    }

    async function adopt(user: number): Promise<string | null> {
      const document = await adoptDraft({userId: user, flush: () => store()});
      if (!document) return null;
      if (!stopped) adopted(document);
      return `/documents/${document.id}`;
    }

    void run(0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [userId, openLast]);

  return userId === null ? undefined : problem;
}

/** The last opened document, else the newest one, else the empty list. */
function lastPath(documents: DocumentSummary[], userId: number) {
  const last = lastOpened();
  const found =
    documents.find(({id}) => last?.userId === userId && id === last.id) ??
    documents[0];
  return found ? `/documents/${found.id}` : '/documents';
}

const unreachable =
  'Your documents cannot be reached. This draft is kept in this browser.';

function passing(error: unknown) {
  const reason = waitReason(error);
  return reason === null
    ? unreachable
    : `This draft is not in your documents yet: ${reason}. It is kept in this browser.`;
}

function refused(error: unknown) {
  const reason = error instanceof ApiError ? `: ${error.message}` : '';
  return `This draft could not be added to your documents${reason}. It is kept in this browser. Reload to try again.`;
}

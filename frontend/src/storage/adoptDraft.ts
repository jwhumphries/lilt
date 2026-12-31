import {createDocument} from '../api/document';
import type {Document} from '../api/types';
import {clearDraft, loadDraft, storeDraft} from './draft';
import {heldKey, readHeld, writeHeld} from './heldText';
import {fingerprint, isBlank, randomKey, sameText, textOf} from './text';

interface AdoptOptions {
  userId: number;
  /** Stores what is typed so far. False when that failed. */
  flush: () => boolean;
}

export class DraftNotStoredError extends Error {}

/**
 * Makes a document from the browser draft and clears the draft. Null when
 * there is none. The draft stays unless the server has its text.
 */
export async function adoptDraft({
  userId,
  flush,
}: AdoptOptions): Promise<Document | null> {
  for (;;) {
    if (!flush()) throw new DraftNotStoredError();
    const draft = loadDraft();
    if (!draft || isBlank(draft)) return null;

    const clientKey = draft.clientKey ?? randomKey();
    if (!draft.clientKey && !storeDraft({...draft, clientKey})) {
      throw new DraftNotStoredError();
    }
    const document = await createDocument({...textOf(draft), clientKey});

    if (!flush()) throw new DraftNotStoredError();
    const now = loadDraft();
    if (!now || sameText(now, draft)) {
      clearDraft();
      return document;
    }
    // Typed on in the meantime. The document takes the later text along, as
    // text it has yet to save, unless someone has changed it already.
    const key = heldKey(document.id);
    if (sameText(document, draft) && !readHeld(key, userId)) {
      const held = writeHeld(key, {
        ...textOf(now),
        userId,
        revision: document.revision,
        grewFrom: [fingerprint(document)],
      });
      if (!held) throw new DraftNotStoredError();
      clearDraft();
      return document;
    }
  }
}

import {whyNot} from '../components/account/problems';
import {randomKey} from '../storage/text';
import type {AppContext} from './app';

export async function newDocument({nav, editor}: AppContext) {
  try {
    const document = await nav?.createDocument(randomKey());
    if (document) nav?.open(`/documents/${document.id}`);
  } catch (error) {
    editor.notify(`A new document could not be made. ${whyNot(error)}`);
  }
}

export async function saveAsNew({nav, store}: AppContext) {
  if (store.kind !== 'document') return;
  const document = await store.saveAsNew();
  if (document) nav?.open(`/documents/${document.id}`);
}

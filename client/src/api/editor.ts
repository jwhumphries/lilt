import client from './client';
import type {DocumentFull} from './documents';

type Stanza = DocumentFull['stanzas'][0];
type Line = Stanza['lines'][0];

export const createStanza = (
  documentId: number,
  data: {title?: string} = {},
): Promise<{stanza: Stanza}> =>
  client.post(`/documents/${documentId}/stanzas`, data).then(r => r.data);

export const updateStanza = (
  documentId: number,
  stanzaId: number,
  data: {title?: string},
): Promise<{stanza: Stanza}> =>
  client
    .patch(`/documents/${documentId}/stanzas/${stanzaId}`, data)
    .then(r => r.data);

export const deleteStanza = (
  documentId: number,
  stanzaId: number,
): Promise<void> =>
  client
    .delete(`/documents/${documentId}/stanzas/${stanzaId}`)
    .then(() => undefined);

export const createLine = (
  documentId: number,
  stanzaId: number,
  data: {content?: string} = {},
): Promise<{line: Line}> =>
  client
    .post(`/documents/${documentId}/stanzas/${stanzaId}/lines`, data)
    .then(r => r.data);

export const updateLine = (
  documentId: number,
  stanzaId: number,
  lineId: number,
  data: {content?: string},
): Promise<{line: Line}> =>
  client
    .patch(`/documents/${documentId}/stanzas/${stanzaId}/lines/${lineId}`, data)
    .then(r => r.data);

export const deleteLine = (
  documentId: number,
  stanzaId: number,
  lineId: number,
): Promise<void> =>
  client
    .delete(`/documents/${documentId}/stanzas/${stanzaId}/lines/${lineId}`)
    .then(() => undefined);

export const reorderLines = (
  documentId: number,
  stanzaId: number,
  ids: number[],
): Promise<void> =>
  client
    .patch(`/documents/${documentId}/stanzas/${stanzaId}/lines/reorder`, {ids})
    .then(() => undefined);

export const reorderStanzas = (
  documentId: number,
  ids: number[],
): Promise<void> =>
  client
    .patch(`/documents/${documentId}/stanzas/reorder`, {ids})
    .then(() => undefined);

export const moveLine = (
  documentId: number,
  lineId: number,
  stanzaId: number,
  afterLineId?: number,
): Promise<void> =>
  client
    .patch(`/documents/${documentId}/lines/${lineId}/move`, {
      stanza_id: stanzaId,
      ...(afterLineId !== undefined && {after_line_id: afterLineId}),
    })
    .then(() => undefined);

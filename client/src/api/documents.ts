import client from './client';

export interface DocumentSummary {
  id: number;
  title: string;
  description: string | null;
  rhyme_scheme: string | null;
  word_count: number;
  line_count: number;
  tags: Array<{id: number; name: string; color: string | null}>;
  updated_at: string;
  created_at: string;
}

export interface DocumentFull extends DocumentSummary {
  stanzas: Array<{
    id: number;
    title: string | null;
    position: number;
    document_id: number;
    lines: Array<{
      id: number;
      content: string;
      position: number;
      stanza_id: number;
    }>;
  }>;
}

export const listDocuments = (): Promise<{documents: DocumentSummary[]}> =>
  client.get('/documents').then(r => r.data);

export const fetchDocument = (id: number): Promise<{document: DocumentFull}> =>
  client.get(`/documents/${id}`).then(r => r.data);

export const createDocument = (
  title: string,
): Promise<{document: DocumentSummary}> =>
  client.post('/documents', {title}).then(r => r.data);

export const updateDocument = (
  id: number,
  data: Partial<
    Pick<DocumentSummary, 'title' | 'description' | 'rhyme_scheme'>
  >,
): Promise<{document: DocumentSummary}> =>
  client.patch(`/documents/${id}`, data).then(r => r.data);

export const deleteDocument = (id: number): Promise<void> =>
  client.delete(`/documents/${id}`).then(() => undefined);

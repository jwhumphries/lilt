import type {DocumentFull} from '../api/documents';

export function serializeDocument(doc: DocumentFull): string {
  return doc.stanzas
    .map(s => s.lines.map(l => l.content).join('\n'))
    .join('\n\n');
}

export function parseText(text: string): string[][] {
  return text.split('\n\n').map(block => block.split('\n'));
}

import type {DocumentFull} from '../api/documents';

export function serializeDocument(doc: DocumentFull): string {
  return doc.stanzas
    .map(s => s.lines.map(l => l.content).join('\n'))
    .join('\n\n');
}

export function parseText(text: string): string[][] {
  return text.split('\n\n').map(block => block.split('\n'));
}

export type DiffOp =
  | {type: 'updateLine'; stanzaId: number; lineId: number; content: string}
  | {
      type: 'createLine';
      stanzaId: number;
      content: string;
      afterLineId: number | undefined;
    }
  | {type: 'deleteLine'; stanzaId: number; lineId: number}
  | {type: 'createStanza'; lines: string[]}
  | {type: 'deleteStanza'; stanzaId: number};

export function diffDocument(parsed: string[][], doc: DocumentFull): DiffOp[] {
  const ops: DiffOp[] = [];
  const maxStanzas = Math.max(parsed.length, doc.stanzas.length);

  for (let si = 0; si < maxStanzas; si++) {
    const stanza = doc.stanzas[si];
    const parsedLines = parsed[si];

    if (!parsedLines) {
      ops.push({type: 'deleteStanza', stanzaId: stanza.id});
      continue;
    }

    if (!stanza) {
      ops.push({type: 'createStanza', lines: parsedLines});
      continue;
    }

    const maxLines = Math.max(parsedLines.length, stanza.lines.length);
    for (let li = 0; li < maxLines; li++) {
      const line = stanza.lines[li];
      const parsedContent = parsedLines[li];

      if (parsedContent === undefined) {
        ops.push({type: 'deleteLine', stanzaId: stanza.id, lineId: line.id});
      } else if (!line) {
        const afterLine = stanza.lines[li - 1];
        ops.push({
          type: 'createLine',
          stanzaId: stanza.id,
          content: parsedContent,
          afterLineId: afterLine?.id,
        });
      } else if (line.content !== parsedContent) {
        ops.push({
          type: 'updateLine',
          stanzaId: stanza.id,
          lineId: line.id,
          content: parsedContent,
        });
      }
    }
  }

  return ops;
}

import {describe, expect, test} from 'vitest';
import {serializeDocument, parseText, diffDocument} from './documentText';
import type {DocumentFull} from '../api/documents';

describe('serializeDocument', () => {
  test('serializes single stanza with lines', () => {
    const doc = {
      stanzas: [
        {
          id: 1,
          title: null,
          position: 0,
          document_id: 1,
          lines: [
            {id: 1, content: 'hello world', position: 0, stanza_id: 1},
            {id: 2, content: 'foo bar', position: 1, stanza_id: 1},
          ],
        },
      ],
    } as DocumentFull;
    expect(serializeDocument(doc)).toBe('hello world\nfoo bar');
  });

  test('serializes multiple stanzas with blank line separator', () => {
    const doc = {
      stanzas: [
        {
          id: 1,
          title: null,
          position: 0,
          document_id: 1,
          lines: [
            {id: 1, content: 'line one', position: 0, stanza_id: 1},
          ],
        },
        {
          id: 2,
          title: null,
          position: 1,
          document_id: 1,
          lines: [
            {id: 3, content: 'line two', position: 0, stanza_id: 2},
          ],
        },
      ],
    } as DocumentFull;
    expect(serializeDocument(doc)).toBe('line one\n\nline two');
  });

  test('serializes empty document', () => {
    const doc = {stanzas: []} as unknown as DocumentFull;
    expect(serializeDocument(doc)).toBe('');
  });
});

describe('parseText', () => {
  test('parses single stanza', () => {
    expect(parseText('hello world\nfoo bar')).toEqual([
      ['hello world', 'foo bar'],
    ]);
  });

  test('parses multiple stanzas separated by blank line', () => {
    expect(parseText('line one\n\nline two')).toEqual([
      ['line one'],
      ['line two'],
    ]);
  });

  test('parses empty string', () => {
    expect(parseText('')).toEqual([['']]);
  });

  test('handles trailing newline', () => {
    expect(parseText('hello\n')).toEqual([['hello', '']]);
  });

  test('handles multiple blank lines as single stanza break', () => {
    expect(parseText('a\n\n\nb')).toEqual([['a'], ['', 'b']]);
  });
});

describe('diffDocument', () => {
  const baseLine = (overrides: Partial<DocumentFull['stanzas'][0]['lines'][0]>) => ({
    id: 0,
    content: '',
    position: 0,
    stanza_id: 1,
    ...overrides,
  });

  const baseStanza = (
    overrides: Partial<DocumentFull['stanzas'][0]>,
    lines: DocumentFull['stanzas'][0]['lines'] = [],
  ) => ({
    id: 0,
    title: null,
    position: 0,
    document_id: 1,
    lines,
    ...overrides,
  });

  test('detects line content update', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'old', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['new']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'updateLine', stanzaId: 1, lineId: 10, content: 'new'},
    ]);
  });

  test('no ops when content unchanged', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'same', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['same']];
    expect(diffDocument(parsed, doc)).toEqual([]);
  });

  test('detects new line appended to stanza', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first', 'second']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'createLine', stanzaId: 1, content: 'second', afterLineId: 10},
    ]);
  });

  test('detects line deletion', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
          baseLine({id: 11, content: 'second', position: 1, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'deleteLine', stanzaId: 1, lineId: 11},
    ]);
  });

  test('detects new stanza', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first'], ['new stanza']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'createStanza', lines: ['new stanza']},
    ]);
  });

  test('detects stanza deletion', () => {
    const doc = {
      stanzas: [
        baseStanza({id: 1, position: 0}, [
          baseLine({id: 10, content: 'first', position: 0, stanza_id: 1}),
        ]),
        baseStanza({id: 2, position: 1}, [
          baseLine({id: 20, content: 'second', position: 0, stanza_id: 2}),
        ]),
      ],
    } as DocumentFull;
    const parsed = [['first']];
    const ops = diffDocument(parsed, doc);
    expect(ops).toEqual([
      {type: 'deleteStanza', stanzaId: 2},
    ]);
  });
});

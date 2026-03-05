import {describe, expect, test} from 'vitest';
import {serializeDocument, parseText} from './documentText';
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

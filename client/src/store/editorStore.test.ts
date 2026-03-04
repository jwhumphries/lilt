import {useEditorStore} from './editorStore';
import type {DocumentFull} from '../api/documents';

const makeDoc = (): DocumentFull => ({
  id: 1,
  title: 'Test',
  description: null,
  rhyme_scheme: null,
  word_count: 0,
  line_count: 0,
  tags: [],
  updated_at: '',
  created_at: '',
  stanzas: [
    {
      id: 10,
      title: null,
      position: 1,
      document_id: 1,
      lines: [
        {id: 100, content: 'A', position: 1, stanza_id: 10},
        {id: 101, content: 'B', position: 2, stanza_id: 10},
      ],
    },
    {
      id: 20,
      title: null,
      position: 2,
      document_id: 1,
      lines: [{id: 200, content: 'C', position: 1, stanza_id: 20}],
    },
  ],
});

beforeEach(() => {
  useEditorStore.setState({
    document: makeDoc(),
    mode: 'write',
    saveStatus: 'idle',
  });
});

test('setStanzaOrder reorders stanzas', () => {
  useEditorStore.getState().setStanzaOrder([20, 10]);
  const {stanzas} = useEditorStore.getState().document!;
  expect(stanzas[0].id).toBe(20);
  expect(stanzas[1].id).toBe(10);
});

test('setLineOrder reorders lines within a stanza', () => {
  useEditorStore.getState().setLineOrder(10, [101, 100]);
  const lines = useEditorStore.getState().document!.stanzas[0].lines;
  expect(lines[0].id).toBe(101);
  expect(lines[1].id).toBe(100);
});

test('moveLineToStanza moves a line between stanzas', () => {
  useEditorStore.getState().moveLineToStanza(100, 10, 20);
  const {stanzas} = useEditorStore.getState().document!;
  expect(stanzas[0].lines).toHaveLength(1);
  expect(stanzas[0].lines[0].id).toBe(101);
  expect(stanzas[1].lines).toHaveLength(2);
  expect(stanzas[1].lines[1].id).toBe(100);
});

test('mode is write after initialization', () => {
  expect(useEditorStore.getState().mode).toBe('write');
});

test('setMode switches to reorder', () => {
  useEditorStore.getState().setMode('reorder');
  expect(useEditorStore.getState().mode).toBe('reorder');
});

test('moveLineToStanza inserts after specified line', () => {
  useEditorStore.getState().moveLineToStanza(101, 10, 20, 200);
  const lines = useEditorStore.getState().document!.stanzas[1].lines;
  expect(lines[0].id).toBe(200);
  expect(lines[1].id).toBe(101);
});

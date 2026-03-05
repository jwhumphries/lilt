import {render, screen, fireEvent} from '@testing-library/react';
import {vi} from 'vitest';
import EditableLine from './EditableLine';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import * as editorApi from '../../api/editor';

vi.mock('../../api/editor');
vi.mock('../../api/analyze', () => ({
  analyzeWords: vi.fn().mockResolvedValue({words: {}}),
  getRhymes: vi.fn().mockResolvedValue({rhymes: []}),
}));

// jsdom doesn't implement Range.getBoundingClientRect
const originalGetBoundingClientRect = Range.prototype.getBoundingClientRect;
beforeAll(() => {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    toJSON: () => '',
  });
});
afterAll(() => {
  Range.prototype.getBoundingClientRect = originalGetBoundingClientRect;
});

const mockLine = {id: 1, content: 'Hello world', position: 1, stanza_id: 10};

beforeEach(() => {
  vi.clearAllMocks();
  useEditorStore.setState({saveStatus: 'idle'});
  useAnalyzeStore.setState({
    phonetics: {},
    rhymeScheme: {},
    rhymeColors: {},
    overlays: {
      syllablesPerWord: false,
      syllablesPerLine: false,
      wordsPerLine: false,
      rhymeScheme: false,
      alliteration: false,
    },
    loading: false,
  });
});

test('renders line content in contentEditable', () => {
  render(
    <EditableLine
      line={mockLine}
      stanzaId={10}
      documentId={1}
      onEnter={vi.fn()}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  expect(editor).toHaveTextContent('Hello world');
  expect(editor).toHaveAttribute('contenteditable', 'true');
});

test('calls onEnter when Enter is pressed', () => {
  const onEnter = vi.fn();
  render(
    <EditableLine
      line={mockLine}
      stanzaId={10}
      documentId={1}
      onEnter={onEnter}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  fireEvent.keyDown(editor, {key: 'Enter'});
  expect(onEnter).toHaveBeenCalledOnce();
});

test('calls onDeleteLine and deleteLine when Backspace on empty line', () => {
  vi.mocked(editorApi.deleteLine).mockResolvedValue(undefined);
  const onDeleteLine = vi.fn();
  render(
    <EditableLine
      line={{...mockLine, content: ''}}
      stanzaId={10}
      documentId={1}
      onEnter={vi.fn()}
      onDeleteLine={onDeleteLine}
    />,
  );
  const editor = screen.getByRole('textbox');
  fireEvent.keyDown(editor, {key: 'Backspace'});
  expect(onDeleteLine).toHaveBeenCalledOnce();
  expect(editorApi.deleteLine).toHaveBeenCalledWith(1, 10, 1);
});

test('strips formatting on paste by preventing default', () => {
  render(
    <EditableLine
      line={{...mockLine, content: ''}}
      stanzaId={10}
      documentId={1}
      onEnter={vi.fn()}
      onDeleteLine={vi.fn()}
    />,
  );
  const editor = screen.getByRole('textbox');
  const prevented = fireEvent.paste(editor, {
    clipboardData: {getData: () => 'pasted text'},
  });
  // fireEvent returns false when preventDefault was called
  expect(prevented).toBe(false);
});

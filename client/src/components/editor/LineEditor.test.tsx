import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import LineEditor from './LineEditor';
import * as editorApi from '../../api/editor';
import {useEditorStore} from '../../store/editorStore';

vi.mock('../../api/editor');

beforeEach(() => vi.clearAllMocks());

const mockLine = {id: 1, content: 'Hello', position: 1, stanza_id: 10};

const renderEditor = (
  overrides: Partial<typeof mockLine> = {},
  handlers: {onEnter?: () => void; onDeleteLine?: () => void} = {},
) => {
  useEditorStore.setState({saveStatus: 'idle'});
  return render(
    <LineEditor
      line={{...mockLine, ...overrides}}
      stanzaId={10}
      documentId={1}
      onEnter={handlers.onEnter ?? vi.fn()}
      onDeleteLine={handlers.onDeleteLine ?? vi.fn()}
    />,
  );
};

test('renders line content', () => {
  renderEditor();
  expect(screen.getByDisplayValue('Hello')).toBeInTheDocument();
});

test('calls onEnter when Enter is pressed', async () => {
  const onEnter = vi.fn();
  renderEditor({}, {onEnter});
  await userEvent.click(screen.getByRole('textbox'));
  await userEvent.keyboard('{Enter}');
  expect(onEnter).toHaveBeenCalledOnce();
});

test('calls onDeleteLine and deleteLine when Backspace on empty line', async () => {
  vi.mocked(editorApi.deleteLine).mockResolvedValue(undefined);
  const onDeleteLine = vi.fn();
  renderEditor({content: ''}, {onDeleteLine});
  await userEvent.click(screen.getByRole('textbox'));
  await userEvent.keyboard('{Backspace}');
  expect(onDeleteLine).toHaveBeenCalledOnce();
  expect(editorApi.deleteLine).toHaveBeenCalledWith(1, 10, 1);
});

test('does not call deleteLine when Backspace on non-empty line', async () => {
  const onDeleteLine = vi.fn();
  renderEditor({content: 'text'}, {onDeleteLine});
  await userEvent.click(screen.getByRole('textbox'));
  await userEvent.keyboard('{Backspace}');
  expect(onDeleteLine).not.toHaveBeenCalled();
  expect(editorApi.deleteLine).not.toHaveBeenCalled();
});

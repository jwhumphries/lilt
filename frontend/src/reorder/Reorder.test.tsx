import {act, fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {StrictMode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {EditorContext} from '../editor/context';
import {EditorController} from '../editor/controller';
import {Reorder} from './Reorder';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() =>
    Promise.resolve(
      'tune T UW1 N\nmoon M UW1 N\ndoor D AO1 R\nshore SH AO1 R\n',
    ),
  ),
}));

const song = '[Verse]\ntune\ndoor\n\n[Chorus]\nmoon\nshore';

function open(content = song, cursorLine = 1) {
  const editor = new EditorController();
  editor.replaceContent(content, {userEvent: 'input'});
  editor.setCursorLine(cursorLine);
  const onLeave = vi.fn();
  const onSendLine = vi.fn();
  const onHoldingChange = vi.fn();
  const {unmount} = render(
    <StrictMode>
      <EditorContext value={editor}>
        <Reorder
          active
          onLeave={onLeave}
          onSendLine={onSendLine}
          onHoldingChange={onHoldingChange}
        />
        <textarea aria-label="Scratchpad" />
      </EditorContext>
    </StrictMode>,
  );
  const user = userEvent.setup();
  return {
    editor,
    onLeave,
    onSendLine,
    onHoldingChange,
    unmount,
    press: (keys: string) => user.keyboard(keys),
    click: (element: Element) => user.click(element),
  };
}

const selected = () => document.querySelector('[data-selected]')?.textContent;
const item = (name: RegExp) => screen.getByRole('button', {name});
const announced = () =>
  document.querySelector('.sr-only[aria-live]')?.textContent;

beforeEach(() => {
  localStorage.clear();
});

describe('Reorder', () => {
  it('opens on the cursor line, focused, and moves the cursor as it picks', async () => {
    const {editor, press, onLeave} = open(song, 2);
    expect(item(/^door/)).toHaveFocus();
    await press('j');
    expect(item(/^moon/)).toHaveFocus();
    expect(editor.cursorLine).toBe(5);
    await press('{Escape}');
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('moves a held line across stanzas, as one undo step on the drop', async () => {
    const {editor, press, onHoldingChange} = open(song, 2);
    await press('{Enter}');
    expect(onHoldingChange).toHaveBeenLastCalledWith(true);
    await press('{ArrowDown}');
    expect(announced()).toBe('Line 1 of 3, Chorus');
    expect(item(/^door/)).toHaveFocus();
    await press('j');
    expect(editor.content).toBe(song);
    await press('{Enter}');
    expect(onHoldingChange).toHaveBeenLastCalledWith(false);
    expect(editor.content).toBe('[Verse]\ntune\n\n[Chorus]\nmoon\ndoor\nshore');
    expect(selected()).toMatch(/^door/);
    await press('u');
    expect(editor.content).toBe(song);
    expect(selected()).toMatch(/^door/);
    fireEvent.keyDown(document.body, {
      key: 'Z',
      code: 'KeyZ',
      ctrlKey: true,
      shiftKey: true,
    });
    expect(editor.content).toContain('moon\ndoor');
  });

  it('puts a held line back with Escape and stays open', async () => {
    const untidy = '\n\ntune\ndoor\n\n\n\nmoon\n';
    const {editor, press, onLeave} = open(untidy, 2);
    await press('{Enter}jj{Escape}');
    expect(editor.content).toBe(untidy);
    expect(selected()).toBe('tune');
    expect(onLeave).not.toHaveBeenCalled();
    await press('{Enter}jk{Enter}');
    expect(editor.content).toBe(untidy);
  });

  it('hands out the rhyme letters again while a line is held', async () => {
    const {editor, press} = open(
      '[Verse]\ndoor\ntune\nmoon\nshore\n\n[Chorus]\nlove',
    );
    let stop = () => {};
    act(() => {
      stop = editor.start();
    });
    expect(await screen.findByRole('button', {name: 'door A'})).toBeVisible();
    await press('{Enter}j');
    expect(item(/^tune/)).toHaveTextContent('tuneA');
    expect(item(/^door/)).toHaveTextContent('doorB');

    // In the next stanza it has nothing to rhyme with.
    await press('jjj');
    const letters = () =>
      [/^tune/, /^moon/, /^shore/, /^door/].map(name => item(name).textContent);
    expect(letters()).toEqual(['tuneA', 'moonA', 'shore', 'door']);
    await press('{Enter}');
    expect(letters()).toEqual(['tuneA', 'moonA', 'shore', 'door']);
    stop();
  });

  it('selects, moves, copies and deletes a whole stanza', async () => {
    const {editor, press} = open(song, 2);
    await press('h');
    expect(selected()).toBe('Verse');
    await press('l');
    expect(selected()).toBe('door');
    await press('h{Enter}j{Enter}');
    expect(announced()).toBe('Dropped. Stanza 2 of 2, Verse');
    expect(editor.content).toBe('[Chorus]\nmoon\nshore\n\n[Verse]\ntune\ndoor');
    await press('d');
    expect(editor.content.match(/Verse/g)).toHaveLength(2);
    await press('xx');
    expect(editor.content).toBe('[Chorus]\nmoon\nshore');
    expect(selected()).toBe('Chorus');
  });

  it('copies, sends and deletes a line', async () => {
    const {editor, press, onSendLine} = open();
    await press('d');
    expect(editor.content).toContain('tune\ntune\ndoor');
    expect(editor.cursorLine).toBe(2);
    await press('s');
    expect(onSendLine.mock.calls).toEqual([[2]]);
    await press('x');
    expect(editor.content).toBe(song);
  });

  it('renames in place, and its keys stay in the name', async () => {
    const {editor, press} = open();
    await press('r');
    expect(screen.getByRole('textbox', {name: 'Stanza name'})).toHaveValue(
      'Verse',
    );
    await press('xjd{Enter}');
    expect(editor.content).toContain('[xjd]\ntune');
    expect(selected()).toBe('xjd');
    await press('r{Backspace}{Enter}');
    expect(editor.content).toBe('tune\ndoor\n\n[Chorus]\nmoon\nshore');
    await press('rNope{Escape}');
    expect(editor.content).not.toContain('Nope');
  });

  it('keeps a typed name when the screen is left', async () => {
    const {editor, press, unmount} = open();
    await press('rIntro');
    unmount();
    expect(editor.content).toContain('[Intro]');
  });

  it('adds a stanza once it has a name', async () => {
    const {editor, press} = open('', 0);
    expect(screen.getByText(/Nothing to reorder/)).toBeVisible();
    await press('jxdhl{Enter}o{Enter}');
    expect(editor.content).toBe('');
    await press('oIntro{Enter}oVerse{Enter}');
    expect(editor.content).toBe('[Intro]\n\n[Verse]');
    expect(selected()).toBe('Verse');
  });

  it('offers the same actions in a menu, with the keys off meanwhile', async () => {
    const {editor, press, click} = open();
    await click(item(/^Actions/));
    expect(screen.getByRole('menuitem', {name: 'Move up'})).toHaveFocus();
    await press('xd');
    expect(editor.content).toBe(song);
    await press('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(item(/^tune/)).toHaveFocus();

    await click(item(/^Actions/));
    await press('{ArrowDown}{Enter}');
    expect(editor.content).toContain('door\ntune');
  });

  it('leaves keys with modifiers and keys typed elsewhere alone', async () => {
    const {editor, press, click} = open();
    await press('{Control>}x{/Control}{Alt>}d{/Alt}{Shift>}X{/Shift}');
    await click(screen.getByRole('textbox', {name: 'Scratchpad'}));
    await press('xdj');
    expect(editor.content).toBe(song);
  });

  it('lets go when the text changes under a held line', async () => {
    const {editor, press} = open(song, 6);
    await press('{Enter}k');
    act(() => {
      editor.replaceContent('only\n\n[Left]', {userEvent: 'input'});
    });
    expect(selected()).toBeTruthy();
    await press('{Enter}{Enter}');
    expect(editor.content).toBe('only\n\n[Left]');
    act(() => {
      editor.replaceContent('', {userEvent: 'input'});
    });
    expect(selected()).toBeUndefined();
  });

  it('leaves focus in the scratchpad when a line comes back from it', async () => {
    const {editor, click} = open();
    const scratchpad = screen.getByRole('textbox', {name: 'Scratchpad'});
    await click(scratchpad);
    act(() => {
      editor.replaceContent(`${song}\nback`, {userEvent: 'input'});
    });
    expect(item(/^back/)).toBeVisible();
    expect(scratchpad).toHaveFocus();
  });
});

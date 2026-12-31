import {EditorView} from '@codemirror/view';
import {fireEvent, render, screen} from '@testing-library/react';
import {StrictMode, act} from 'react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EditorContext} from '../editor/context';
import {EditorController} from '../editor/controller';
import {maxScratchpadBytes} from '../editor/limits';
import {defaultSettings, updateSettings} from '../storage/settings';
import {Scratchpad} from './Scratchpad';
import {scratchpadFor, sendLine} from './scratchpadLines';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('love L AH1 V\n')),
}));

let editor: EditorController;
let stop: () => void;
const onClose = vi.fn();
const onMode = vi.fn();

function draft(content: string, scratchpad: string) {
  return JSON.stringify({v: 1, title: '', content, scratchpad, updatedAt: 'x'});
}

function open(content = 'one\ntwo', scratchpad = 'spare\nother') {
  localStorage.setItem('lilt:draft', draft(content, scratchpad));
  editor = new EditorController();
  stop = editor.start();
  return show();
}

function show() {
  return render(
    <StrictMode>
      <EditorContext value={editor}>
        <Scratchpad onClose={onClose} onMode={onMode} />
      </EditorContext>
    </StrictMode>,
  );
}

function box() {
  return screen.getByRole('textbox', {name: 'Scratchpad'});
}

function view() {
  return EditorView.findFromDOM(box())!;
}

function type(text: string) {
  view().dispatch(view().state.replaceSelection(text), {
    userEvent: 'input.type',
  });
}

function press(init: KeyboardEventInit) {
  fireEvent.keyDown(box(), init);
}

const undo = {key: 'z', code: 'KeyZ', ctrlKey: true};

beforeEach(() => {
  // Off macOS, where Mod is Ctrl. happy-dom calls every Alt key AltGraph.
  vi.spyOn(KeyboardEvent.prototype, 'getModifierState').mockReturnValue(false);
  localStorage.clear();
  updateSettings(defaultSettings);
  onClose.mockClear();
  onMode.mockClear();
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
});

describe('Scratchpad', () => {
  it('saves what is typed', () => {
    open();
    type('a ');
    expect(editor.scratchpad).toBe('a spare\nother');
  });

  it('shows a sent line as one undo step and keeps the cursor', () => {
    open();
    view().dispatch({selection: {anchor: 3}});
    type('X');
    act(() => {
      sendLine(editor, 0);
    });
    expect(view().state.doc.toString()).toBe('spaXre\nother\none');
    expect(view().state.selection.main.head).toBe(4);

    press(undo);
    expect(editor.scratchpad).toBe('spaXre\nother');
    press(undo);
    expect(editor.scratchpad).toBe('spare\nother');
    expect(editor.content).toBe('two');
  });

  it('follows another tab, and undo leaves that text alone', () => {
    open();
    type('X');
    const newValue = draft('one', 'Xspare\nother\nfrom there');
    act(() => {
      editor.saveNow();
      localStorage.setItem('lilt:draft', newValue);
      window.dispatchEvent(
        new StorageEvent('storage', {key: 'lilt:draft', newValue}),
      );
    });
    expect(view().state.doc.toString()).toBe('Xspare\nother\nfrom there');
    press(undo);
    expect(editor.scratchpad).toBe('spare\nother\nfrom there');
  });

  it('refuses text over the limit whole and says so', () => {
    open('', 'a');
    type('x'.repeat(maxScratchpadBytes));
    expect(view().state.doc.toString()).toBe('a');
    expect(editor.scratchpad).toBe('a');
    expect(editor.status).toContain('scratchpad is full');
  });

  it.each([false, true])('brings a line back with Alt+S, vim %s', vim => {
    updateSettings({...defaultSettings, vim});
    open();
    const appKey = vi.fn();
    editor.keys.push({key: 'Alt-s', run: appKey});
    press({key: 'ß', code: 'KeyS', altKey: true});
    expect(editor.content).toBe('one\nspare\ntwo');
    expect(editor.scratchpad).toBe('other');
    expect(appKey).not.toHaveBeenCalled();
  });

  it('leaves the other app keys working', () => {
    open();
    press({key: '0', code: 'Digit0', altKey: true});
    expect(editor.zen).toBe(true);
  });

  it('brings a line back and closes with the mouse', () => {
    open();
    const button = screen.getByRole('button', {name: 'Bring back'});
    // Not the default action, which would take the focus.
    expect(fireEvent.mouseDown(button)).toBe(false);
    fireEvent.click(button);
    expect(editor.content).toBe('one\nspare\ntwo');
    fireEvent.click(screen.getByRole('button', {name: 'Close'}));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps its cursor and undo while closed', () => {
    const {unmount} = open();
    type('X');
    unmount();
    sendLine(editor, 0);
    show();
    expect(view().state.selection.main.head).toBe(1);
    press(undo);
    expect(editor.scratchpad).toBe('Xspare\nother');
    press(undo);
    expect(editor.scratchpad).toBe('spare\nother');
  });

  it('follows the vim setting and reports its mode while focused', () => {
    open();
    type('X');
    act(() => updateSettings({...defaultSettings, vim: true}));
    expect(onMode).not.toHaveBeenCalledWith('Normal');
    act(() => scratchpadFor(editor).focus());
    expect(onMode).toHaveBeenLastCalledWith('Normal');
    expect(scratchpadFor(editor).hasFocus).toBe(true);
    act(() => box().blur());
    expect(onMode).toHaveBeenLastCalledWith(null);
    expect(scratchpadFor(editor).hasFocus).toBe(false);

    act(() => updateSettings(defaultSettings));
    press(undo);
    expect(editor.scratchpad).toBe('spare\nother');
  });
});

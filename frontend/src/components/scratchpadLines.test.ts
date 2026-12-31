import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EditorController} from '../editor/controller';
import {maxContentBytes, maxScratchpadBytes} from '../editor/limits';
import {defaultSettings, updateSettings} from '../storage/settings';
import {bringBack, scratchpadFor, sendLine, sendLines} from './scratchpadLines';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('love L AH1 V\n')),
}));

let cleanup = () => {};

function open(content: string, scratchpad = '') {
  localStorage.setItem(
    'lilt:draft',
    JSON.stringify({v: 1, title: '', content, scratchpad, updatedAt: 'x'}),
  );
  const editor = new EditorController();
  cleanup = editor.start();
  return editor;
}

function both(editor: EditorController) {
  return [editor.content, editor.scratchpad];
}

beforeEach(() => {
  localStorage.clear();
  updateSettings(defaultSettings);
});

afterEach(() => cleanup());

describe('sendLine', () => {
  it.each([
    ['a middle line', 'a\nb\nc', 1, '', 'a\nc', 'b'],
    ['the first line', 'a\nb', 0, '', 'b', 'a'],
    ['the last line', 'a\nb', 1, '', 'a', 'b'],
    ['the only line', 'a', 0, '', '', 'a'],
    ['a heading', '[Verse]\na', 0, '', 'a', '[Verse]'],
    ['after other lines', 'a\nb', 0, 'x\ny', 'b', 'x\ny\na'],
    ['into an empty last line', 'a\nb', 0, 'x\n', 'b', 'x\na'],
  ])('moves %s', (_, content, line, scratchpad, left, sent) => {
    const editor = open(content, scratchpad);
    expect(sendLine(editor, line)).toBe(true);
    expect(both(editor)).toEqual([left, sent]);
  });

  it.each([
    ['a blank line', 'a\n \nb', 1],
    ['an empty document', '', 0],
    ['a line that is not there', 'a', 4],
  ])('leaves %s alone', (_, content, line) => {
    const editor = open(content, 'x');
    expect(sendLine(editor, line)).toBe(false);
    expect(both(editor)).toEqual([content, 'x']);
    expect(editor.undo()).toBe(false);
  });
});

describe('sendLines', () => {
  it('moves the current line and stays in place for the next', () => {
    const editor = open('a\nb\nc\nd');
    editor.setCursorLine(1);
    sendLines(editor);
    expect(editor.cursorLine).toBe(1);
    sendLines(editor);
    expect(both(editor)).toEqual(['a\nd', 'b\nc']);
  });

  it('moves every line the selection touches, without its blank ones', () => {
    const editor = open('');
    editor.replaceContent('a\nbb\n\ncc\nd', {
      selection: {anchor: 7, head: 3},
      userEvent: 'input',
    });
    sendLines(editor);
    expect(both(editor)).toEqual(['a\nd', 'bb\ncc']);
  });
});

describe('bringBack', () => {
  it('puts lines below the cursor line, in order', () => {
    const editor = open('a\nb', 'x\ny\nz');
    expect(bringBack(editor)).toBe(true);
    expect(both(editor)).toEqual(['a\nx\nb', 'y\nz']);
    expect(editor.cursorLine).toBe(1);
    bringBack(editor);
    bringBack(editor);
    expect(both(editor)).toEqual(['a\nx\ny\nz\nb', '']);
    expect(bringBack(editor)).toBe(false);
  });

  it('works on the last line and in an empty document', () => {
    const last = open('a\nb', 'x');
    last.setCursorLine(1);
    bringBack(last);
    expect(last.content).toBe('a\nb\nx');
    cleanup();

    const empty = open('', 'x');
    bringBack(empty);
    expect(empty.content).toBe('x');
  });

  it('leaves a blank scratchpad line alone', () => {
    const editor = open('a', '\nx');
    expect(bringBack(editor)).toBe(false);
    expect(both(editor)).toEqual(['a', '\nx']);
  });
});

describe('limits', () => {
  it('sends nothing when the scratchpad is full', () => {
    const full = 'x'.repeat(maxScratchpadBytes);
    const editor = open('a\nb', full);
    expect(sendLines(editor)).toBe(false);
    expect(editor.content).toBe('a\nb');
    expect(editor.scratchpad).toBe(full);
    expect(editor.status).toContain('scratchpad is full');
  });

  it('brings nothing back when the document is full', () => {
    const full = 'x'.repeat(maxContentBytes);
    const editor = open(full, 'a\nb');
    expect(bringBack(editor)).toBe(false);
    expect(editor.content).toBe(full);
    expect(editor.scratchpad).toBe('a\nb');
    expect(editor.status).toContain('document is full');
  });
});

it('gives each side its own undo, one step per move', () => {
  const editor = open('a\nb\nc');
  sendLines(editor);
  sendLines(editor);
  editor.undo();
  expect(both(editor)).toEqual(['b\nc', 'a\nb']);
  editor.undo();
  expect(both(editor)).toEqual(['a\nb\nc', 'a\nb']);
  expect(scratchpadFor(editor)).toBe(scratchpadFor(editor));
});

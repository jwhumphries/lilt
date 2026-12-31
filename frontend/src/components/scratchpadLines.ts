import type {EditorController} from '../editor/controller';
import {ScratchpadEditor} from './scratchpadEditor';

const scratchpads = new WeakMap<EditorController, ScratchpadEditor>();

/** The one scratchpad editor of a document, made when first needed. */
export function scratchpadFor(editor: EditorController): ScratchpadEditor {
  let scratchpad = scratchpads.get(editor);
  if (!scratchpad) {
    scratchpad = new ScratchpadEditor(editor, [
      {key: 'Alt-s', run: () => bringBack(editor)},
    ]);
    scratchpads.set(editor, scratchpad);
  }
  return scratchpad;
}

/**
 * Moves the current or selected lyrics to the end of the scratchpad. Blank
 * lines are not kept. False when nothing moved.
 */
export function sendLines(editor: EditorController): boolean {
  const {first, last} = editor.selectedLines;
  return send(editor, first, last);
}

/** Moves one line of `content`, counted from zero. */
export function sendLine(editor: EditorController, line: number): boolean {
  return send(editor, line, line);
}

/**
 * Moves the scratchpad's current or selected lines below the lyrics cursor,
 * which follows them, so the next ones land in order. False when nothing moved.
 */
export function bringBack(editor: EditorController): boolean {
  const scratchpad = scratchpadFor(editor);
  const {first, last} = scratchpad.selectedLines;
  const lines = textLines(editor.scratchpad.split('\n'), first, last);
  if (lines.length === 0) return false;

  const before = editor.content === '' ? [] : editor.content.split('\n');
  const at = Math.min(editor.cursorLine + 1, before.length);
  const after = [...before.slice(0, at), ...lines, ...before.slice(at)];
  const added = editor.replaceContent(after.join('\n'), {
    selection: {anchor: lineStart(after, at + lines.length - 1)},
    userEvent: 'input',
  });
  if (added) scratchpad.removeLines(first, last);
  return added;
}

function send(editor: EditorController, first: number, last: number) {
  const before = editor.content.split('\n');
  const lines = textLines(before, first, last);
  // The side that can refuse goes first, so text is never on neither side.
  if (lines.length === 0 || !scratchpadFor(editor).append(lines)) return false;

  const after = [...before.slice(0, first), ...before.slice(last + 1)];
  return editor.replaceContent(after.join('\n'), {
    selection: {anchor: lineStart(after, Math.min(first, after.length - 1))},
    userEvent: 'delete.line',
  });
}

function textLines(lines: string[], first: number, last: number) {
  return lines.slice(first, last + 1).filter(line => line.trim() !== '');
}

function lineStart(lines: string[], index: number) {
  return lines.slice(0, index).reduce((sum, {length}) => sum + length + 1, 0);
}

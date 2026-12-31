import type {EditorController} from '../editor/controller';

/** Puts the title and the lyrics on the clipboard and says so in the bar. */
export async function copyAllText(editor: EditorController) {
  const text = [editor.title, editor.content].filter(Boolean).join('\n\n');
  if (!text) {
    editor.notify('There is nothing to copy yet.');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    editor.notify('Copied the title and lyrics.');
  } catch {
    editor.notify('Not copied. Select the text and copy it yourself.');
  }
}

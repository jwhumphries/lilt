import {createContext, use, useSyncExternalStore} from 'react';
import type {EditorController} from './controller';

export const EditorContext = createContext<EditorController | null>(null);

export function useEditor(): EditorController {
  const editor = use(EditorContext);
  if (!editor) throw new Error('useEditor needs an EditorContext');
  return editor;
}

/**
 * Follows one value of the open document, such as `editor => editor.analysis`.
 * The component renders again only when that value changes.
 */
export function useEditorValue<T>(read: (editor: EditorController) => T): T {
  const editor = useEditor();
  return useSyncExternalStore(editor.subscribe, () => read(editor));
}

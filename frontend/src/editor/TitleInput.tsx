import type {KeyboardEvent} from 'react';
import {useEditor, useEditorValue} from './context';

export function TitleInput() {
  const editor = useEditor();
  const title = useEditorValue(({title}) => title);

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    event.preventDefault();
    editor.enterText();
  }

  return (
    <input
      ref={input => editor.attachTitle(input)}
      type="text"
      aria-label="Title"
      placeholder="Untitled"
      autoComplete="off"
      className="block w-full bg-transparent font-display text-[24px] leading-[1.2] font-semibold outline-none placeholder:text-muted"
      value={title}
      onChange={event => editor.setTitle(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

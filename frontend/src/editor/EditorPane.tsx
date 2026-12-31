import {useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useEditor} from './context';
import {TitleInput} from './TitleInput';

/** The title and the lyrics. Hide it with CSS rather than unmounting it. */
export function EditorPane() {
  const editor = useEditor();
  const parentRef = useRef<HTMLDivElement>(null);
  // The title sits inside CodeMirror's scroller, so the page scrolls as one.
  const [header] = useState(() => document.createElement('div'));

  useLayoutEffect(() => {
    if (!parentRef.current) return undefined;
    const unmount = editor.mount(parentRef.current, header);
    editor.focus();
    return unmount;
  }, [editor, header]);

  return (
    <div ref={parentRef} className="h-full min-h-0">
      {createPortal(<TitleInput />, header)}
    </div>
  );
}

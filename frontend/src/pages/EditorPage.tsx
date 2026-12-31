import {useEffect, useState} from 'react';
import type {MouseEvent} from 'react';
import {BottomBar} from '../components/BottomBar';
import {overlayKeys} from '../editor/bindings';
import {EditorContext, useEditor, useEditorValue} from '../editor/context';
import {EditorController} from '../editor/controller';
import {EditorPane} from '../editor/EditorPane';
import {handleAppKey, keyHint} from '../editor/keys';
import {useSettings} from '../hooks/useSettings';

export function EditorPage() {
  const [editor] = useState(() => new EditorController());

  useEffect(() => editor.start(), [editor]);

  useEffect(() => {
    // With the text focused, its own key handler has already run.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.defaultPrevented) handleAppKey(event, editor.keys);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  return (
    <EditorContext value={editor}>
      <EditorPane />
      <EditorBar />
    </EditorContext>
  );
}

function EditorBar() {
  const editor = useEditor();
  const mode = useEditorValue(({mode}) => mode);
  const zen = useEditorValue(({zen}) => zen);
  const status = useEditorValue(({status}) => status);
  const [{overlays, vim}] = useSettings();

  return (
    <div
      role="presentation"
      // Room for vim's longest mode name, so the toggles hold still.
      className={vim ? 'contents [&_.bar-mode]:min-w-[86px]' : 'contents'}
      onMouseDown={keepFocus}
    >
      <BottomBar
        mode={mode}
        toggles={overlayKeys.map(({id, label, key}) => ({
          id,
          label,
          keyHint: keyHint(key),
          pressed: overlays[id],
        }))}
        actions={[]}
        status={status}
        zen={zen}
        onToggle={id => editor.toggleOverlay(id)}
        onAction={() => {}}
      />
    </div>
  );
}

// A click anywhere in the bar leaves the cursor in the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

import {useEffect, useState} from 'react';
import {AppContext} from '../commands/app';
import {CommandPalette} from '../commands/CommandPalette';
import {toggleScratchpad} from '../commands/scratchpad';
import {ShortcutsDialog} from '../commands/ShortcutsDialog';
import {StartOverDialog} from '../commands/StartOverDialog';
import {useAppKeys} from '../commands/useAppKeys';
import {useAppView} from '../commands/useAppView';
import {EditorBar} from '../components/EditorBar';
import {Scratchpad} from '../components/Scratchpad';
import {EditorContext} from '../editor/context';
import {EditorPane} from '../editor/EditorPane';

export function EditorPage() {
  const [app] = useState(() => new AppContext());
  const {dialog, scratchpad} = useAppView(app);
  const [scratchpadMode, setScratchpadMode] = useState<string | null>(null);
  const {editor} = app;
  const closeDialog = () => app.show({dialog: null});

  useEffect(() => editor.start(), [editor]);
  useAppKeys(app);

  return (
    <EditorContext value={editor}>
      <div className="relative flex min-h-0">
        <div
          className={
            scratchpad ? 'min-w-0 flex-1 narrow:invisible' : 'min-w-0 flex-1'
          }
        >
          <EditorPane />
        </div>
        {scratchpad && (
          <Scratchpad
            onClose={() => toggleScratchpad(app)}
            onMode={setScratchpadMode}
          />
        )}
      </div>
      <EditorBar app={app} scratchpadMode={scratchpadMode} />
      {dialog === 'palette' && (
        <CommandPalette app={app} onClose={closeDialog} />
      )}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={closeDialog} />}
      {dialog === 'startOver' && <StartOverDialog onClose={closeDialog} />}
    </EditorContext>
  );
}

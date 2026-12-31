import {useEffect, useState} from 'react';
import {createApp} from '../commands/app';
import type {DialogName} from '../commands/app';
import {CommandPalette} from '../commands/CommandPalette';
import {ShortcutsDialog} from '../commands/ShortcutsDialog';
import {StartOverDialog} from '../commands/StartOverDialog';
import {useAppKeys} from '../commands/useAppKeys';
import {EditorBar} from '../components/EditorBar';
import {EditorContext} from '../editor/context';
import {EditorPane} from '../editor/EditorPane';

export function EditorPage() {
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [app] = useState(() => createApp(setDialog));
  const {editor} = app;
  const close = () => setDialog(null);

  useEffect(() => editor.start(), [editor]);
  useAppKeys(app, dialog !== null);

  return (
    <EditorContext value={editor}>
      <EditorPane />
      <EditorBar app={app} />
      {dialog === 'palette' && <CommandPalette app={app} onClose={close} />}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={close} />}
      {dialog === 'startOver' && <StartOverDialog onClose={close} />}
    </EditorContext>
  );
}

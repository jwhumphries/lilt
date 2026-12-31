import {useEffect, useState} from 'react';
import {leave} from '../commands/account';
import type {AppContext, Screen} from '../commands/app';
import {CommandPalette} from '../commands/CommandPalette';
import {sendFromReorder, toggleScratchpad} from '../commands/scratchpad';
import {loadReorder, toggleReorder} from '../commands/screens';
import {ShortcutsDialog} from '../commands/ShortcutsDialog';
import {StartOverDialog} from '../commands/StartOverDialog';
import {useAppKeys} from '../commands/useAppKeys';
import {useAppView} from '../commands/useAppView';
import {SignOutDialog} from '../components/account/SignOutDialog';
import {CornerButtons} from '../components/CornerButtons';
import {EditorBar} from '../components/EditorBar';
import {Scratchpad} from '../components/Scratchpad';
import {EditorContext} from '../editor/context';
import {EditorPane} from '../editor/EditorPane';
import {whenIdle} from '../lib/whenIdle';

interface EditorPageProps {
  app: AppContext;
  /** What the page has to say when the editor has nothing. */
  notice?: string;
}

export function EditorPage({app, notice}: EditorPageProps) {
  const {dialog, scratchpad, screen, shown} = useAppView(app);
  const [scratchpadMode, setScratchpadMode] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);
  const {editor, Reorder, attachReorder} = app;
  const closeDialog = () => app.show({dialog: null});

  useEffect(() => editor.start(), [editor]);
  useEffect(
    // A failure shows when Reorder is asked for, which tries again.
    () => whenIdle(() => void loadReorder(app).catch(() => {})),
    [app],
  );
  useAppKeys(app);

  // Hidden, but laid out, so that the lyrics keep scrolling to their cursor.
  function layer(name: Screen) {
    if (shown === name) return 'absolute inset-0 z-1 bg-base-100 *:h-full';
    return `absolute inset-0 *:h-full ${screen === name ? '' : 'invisible'}`;
  }

  return (
    <EditorContext value={editor}>
      <div className="relative flex min-h-0">
        <div
          className={`relative min-w-0 flex-1 ${scratchpad ? 'narrow:invisible' : ''}`}
        >
          <div className={layer('write')}>
            <EditorPane />
          </div>
          {Reorder && (screen === 'reorder' || shown === 'reorder') && (
            <div className={layer('reorder')}>
              <Reorder
                ref={attachReorder}
                active={screen === 'reorder'}
                onLeave={() => toggleReorder(app)}
                onSendLine={line => sendFromReorder(app, line)}
                onHoldingChange={setHolding}
              />
            </div>
          )}
          <CornerButtons app={app} />
        </div>
        {scratchpad && (
          <Scratchpad
            onClose={() => toggleScratchpad(app)}
            onMode={setScratchpadMode}
          />
        )}
      </div>
      <EditorBar
        app={app}
        scratchpadMode={scratchpadMode}
        holding={holding}
        notice={notice}
      />
      {dialog === 'palette' && (
        <CommandPalette app={app} onClose={closeDialog} />
      )}
      {dialog === 'shortcuts' && <ShortcutsDialog onClose={closeDialog} />}
      {dialog === 'signOut' && (
        <SignOutDialog
          onClose={closeDialog}
          onConfirm={() => {
            closeDialog();
            void leave(app);
          }}
        />
      )}
      {dialog === 'startOver' && <StartOverDialog onClose={closeDialog} />}
    </EditorContext>
  );
}

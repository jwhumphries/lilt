import type {MouseEvent} from 'react';
import type {AppContext} from '../commands/app';
import {commands, isAvailable} from '../commands/registry';
import type {Command} from '../commands/registry';
import {useAppView} from '../commands/useAppView';
import {useEditorValue} from '../editor/context';
import {isMac, keyHint} from '../editor/keys';
import {useSettings} from '../hooks/useSettings';
import {holdHint, pickHint, touchHint} from '../reorder/hints';
import {BottomBar} from './BottomBar';
import type {BarItem} from './BottomBar';

interface EditorBarProps {
  app: AppContext;
  /** Vim's mode in the scratchpad while that has the focus. */
  scratchpadMode: string | null;
  /** Whether Reorder holds a line or stanza. */
  holding: boolean;
  /** What the page has to say when the editor has nothing. */
  notice?: string;
}

export function EditorBar({
  app,
  scratchpadMode,
  holding,
  notice,
}: EditorBarProps) {
  const mode = useEditorValue(({mode}) => mode);
  const zenInWrite = useEditorValue(({zen}) => zen);
  const status = useEditorValue(({status}) => status);
  const {progress} = useEditorValue(({saveState}) => saveState);
  // `pressed` reads both of these, so they have to render this again.
  const reordering = useAppView(app).screen === 'reorder';
  const [{vim}] = useSettings();

  const zen = zenInWrite && !reordering;
  const reorderMode = holding ? 'Moving' : 'Reorder';
  const actions = buttons('action', app);
  // A phone has no Escape, so the way back to Write stays in reach.
  const isPinned = ({id}: BarItem) => reordering && id === 'reorder';
  const pinned = [...actions.filter(isPinned), ...buttons('pinned', app)];

  function run(id: string) {
    commands.find(command => command.id === id)?.run(app);
  }

  return (
    <div
      role="presentation"
      className={[
        'contents',
        // Room for vim's longest mode name, so the toggles hold still.
        vim && '[&_.bar-mode]:min-w-[86px]',
        isMac() && '[--bar-width:1340px]',
      ]
        .filter(Boolean)
        .join(' ')}
      onMouseDown={keepFocus}
    >
      <BottomBar
        mode={scratchpadMode ?? (reordering ? reorderMode : mode)}
        toggles={buttons('toggle', app)}
        actions={actions.filter(item => !isPinned(item))}
        pinned={zen ? [leaveZen] : pinned}
        hint={reordering ? (holding ? holdHint : pickHint) : undefined}
        touchHint={reordering ? touchHint : undefined}
        status={status ?? notice}
        choices={buttons('choice', app)}
        progress={app.store.kind === 'document' ? (progress ?? '') : undefined}
        zen={zen}
        onPress={run}
      />
    </div>
  );
}

// Zen has a key, but a phone does not.
const leaveZen = {id: 'zen', label: 'Leave zen', touchOnly: true};

function buttons(place: Command['bar'], app: AppContext) {
  return commands
    .filter(command => command.bar === place && isAvailable(command, app))
    .map(({id, label, barLabel, key, pressed}) => ({
      id,
      label: barLabel?.(app) ?? label,
      keyHint: key && keyHint(key),
      pressed: pressed?.(app),
    }));
}

// A click anywhere in the bar leaves the cursor in the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

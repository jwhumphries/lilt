import type {MouseEvent} from 'react';
import type {AppContext} from '../commands/app';
import {commands} from '../commands/registry';
import type {Command} from '../commands/registry';
import {useAppView} from '../commands/useAppView';
import {useEditorValue} from '../editor/context';
import {keyHint} from '../editor/keys';
import {useSettings} from '../hooks/useSettings';
import {BottomBar} from './BottomBar';

interface EditorBarProps {
  app: AppContext;
  /** Vim's mode in the scratchpad while that has the focus. */
  scratchpadMode: string | null;
}

export function EditorBar({app, scratchpadMode}: EditorBarProps) {
  const mode = useEditorValue(({mode}) => mode);
  const zen = useEditorValue(({zen}) => zen);
  const status = useEditorValue(({status}) => status);
  // `pressed` reads both of these, so they have to render this again.
  useAppView(app);
  const [{vim}] = useSettings();

  function run(id: string) {
    commands.find(command => command.id === id)?.run(app);
  }

  return (
    <div
      role="presentation"
      // Room for vim's longest mode name, so the toggles hold still.
      className={vim ? 'contents [&_.bar-mode]:min-w-[86px]' : 'contents'}
      onMouseDown={keepFocus}
    >
      <BottomBar
        mode={scratchpadMode ?? mode}
        toggles={buttons('toggle', app)}
        actions={buttons('action', app)}
        pinned={zen ? [leaveZen] : buttons('pinned', app)}
        status={status}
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
    .filter(({bar}) => bar === place)
    .map(({id, label, key, pressed}) => ({
      id,
      label,
      keyHint: key && keyHint(key),
      pressed: pressed?.(app),
    }));
}

// A click anywhere in the bar leaves the cursor in the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

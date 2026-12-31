import type {MouseEvent} from 'react';
import type {AppContext} from '../commands/app';
import {commands} from '../commands/registry';
import type {Command} from '../commands/registry';
import {useEditorValue} from '../editor/context';
import {keyHint} from '../editor/keys';
import {useSettings} from '../hooks/useSettings';
import {BottomBar} from './BottomBar';

export function EditorBar({app}: {app: AppContext}) {
  const mode = useEditorValue(({mode}) => mode);
  const zen = useEditorValue(({zen}) => zen);
  const status = useEditorValue(({status}) => status);
  // `pressed` reads the settings, so they have to render this again.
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
        mode={mode}
        toggles={buttons('toggle')}
        actions={buttons('action')}
        status={status}
        zen={zen}
        onPress={run}
      />
    </div>
  );
}

function buttons(place: Command['bar']) {
  return commands
    .filter(({bar}) => bar === place)
    .map(({id, label, key, pressed}) => ({
      id,
      label,
      keyHint: key && keyHint(key),
      pressed: pressed?.(),
    }));
}

// A click anywhere in the bar leaves the cursor in the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

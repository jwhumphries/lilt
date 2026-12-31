import type {MouseEvent} from 'react';
import type {AppContext} from '../commands/app';
import {commands, isAvailable} from '../commands/registry';
import {useAppView} from '../commands/useAppView';
import {useEditorValue} from '../editor/context';

interface CornerButtonsProps {
  app: AppContext;
}

/** The way off the page, in its top right corner. */
export function CornerButtons({app}: CornerButtonsProps) {
  const zen = useEditorValue(({zen}) => zen);
  const {screen} = useAppView(app);
  if (zen && screen === 'write') return null;

  return (
    <div className="absolute top-2 right-3 z-2 bg-base-100">
      {commands
        .filter(
          command => command.bar === 'corner' && isAvailable(command, app),
        )
        .map(command => (
          <button
            key={command.id}
            type="button"
            className="bar-button text-muted"
            onMouseDown={keepFocus}
            onClick={() => command.run(app)}
          >
            {command.label}
          </button>
        ))}
    </div>
  );
}

// A click must not take the cursor out of the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

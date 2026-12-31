import {useId, useState} from 'react';
import type {KeyboardEvent} from 'react';
import {flushSync} from 'react-dom';
import {ModalDialog} from '../components/ModalDialog';
import {keyHint} from '../editor/keys';
import type {AppContext} from './app';
import {commands, commandTitle, isAvailable} from './registry';
import type {Command} from './registry';

interface CommandPaletteProps {
  app: AppContext;
  onClose: () => void;
}

export function CommandPalette({app, onClose}: CommandPaletteProps) {
  const listId = useId();
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState(0);
  // Named once, while the focus is still where the command will find it.
  const [named] = useState(() => nameCommands(app));
  const found = findCommands(named, filter);
  const pickedId = found[picked]?.command.id;

  function run(command: Command) {
    // The focus has to be back first: the command may move it again.
    // eslint-disable-next-line @eslint-react/dom-no-flush-sync -- see above
    flushSync(onClose);
    command.run(app);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
    if (step) {
      event.preventDefault();
      if (found.length)
        setPicked((picked + step + found.length) % found.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = found[picked]?.command;
      if (command) run(command);
    }
  }

  return (
    <ModalDialog label="Commands" onClose={onClose}>
      <input
        type="text"
        role="combobox"
        aria-label="Type a command"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={pickedId && `${listId}-${pickedId}`}
        placeholder="Type a command"
        autoComplete="off"
        spellCheck={false}
        className="w-full px-3 py-2.5 text-[16px] outline-none placeholder:text-muted"
        value={filter}
        onChange={event => {
          setFilter(event.target.value);
          setPicked(0);
        }}
        onKeyDown={onKeyDown}
      />
      <div
        id={listId}
        role="listbox"
        aria-label="Commands"
        className="max-h-[56dvh] overflow-y-auto"
      >
        {found.map(({command, title}, index) => (
          <button
            key={command.id}
            ref={index === picked ? scrollIntoView : undefined}
            id={`${listId}-${command.id}`}
            type="button"
            role="option"
            aria-selected={index === picked}
            tabIndex={-1}
            className="flex w-full cursor-pointer justify-between gap-4 px-3 py-2 text-left aria-selected:bg-wash"
            // Not on enter: the list may scroll under a still mouse.
            onMouseMove={() => setPicked(index)}
            onMouseDown={event => event.preventDefault()}
            onClick={() => run(command)}
          >
            {title}
            {command.key && (
              <kbd aria-hidden="true" className="font-[inherit] text-muted">
                {keyHint(command.key)}
              </kbd>
            )}
          </button>
        ))}
      </div>
      {found.length === 0 && (
        <p role="status" className="px-3 py-2">
          No command matches that.
        </p>
      )}
    </ModalDialog>
  );
}

interface NamedCommand {
  command: Command;
  title: string;
}

function nameCommands(app: AppContext): NamedCommand[] {
  return commands
    .filter(command => command.id !== 'palette' && isAvailable(command, app))
    .map(command => ({command, title: commandTitle(command, app)}));
}

function findCommands(named: NamedCommand[], filter: string) {
  const words = filter.toLowerCase().split(/\s+/);
  return named.filter(({title}) =>
    words.every(word => title.toLowerCase().includes(word)),
  );
}

function scrollIntoView(option: HTMLElement | null) {
  option?.scrollIntoView({block: 'nearest'});
}

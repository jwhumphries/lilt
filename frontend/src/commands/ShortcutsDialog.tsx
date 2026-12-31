import {ModalDialog} from '../components/ModalDialog';
import {keyHint} from '../editor/keys';
import {commands} from './registry';

// The editor's own keys. They are not commands: they only work in the text.
const editingKeys = [
  {label: 'Move the line up', key: 'Alt-ArrowUp'},
  {label: 'Move the line down', key: 'Alt-ArrowDown'},
  {label: 'Undo', key: 'Mod-z'},
  {label: 'Redo', key: 'Mod-Shift-z'},
];

export function ShortcutsDialog({onClose}: {onClose: () => void}) {
  return (
    <ModalDialog label="Keyboard shortcuts" onClose={onClose}>
      <div className="flex items-baseline justify-between px-3 py-2">
        <h2 className="text-[16px] font-semibold">Keyboard shortcuts</h2>
        <button
          type="button"
          className="cursor-pointer text-muted hover:text-base-content"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <dl className="max-h-[56dvh] overflow-y-auto">
        {[...commands, ...editingKeys].map(
          ({label, key}) =>
            key && (
              <div key={key} className="flex justify-between gap-4 px-3 py-1">
                <dt>{label}</dt>
                <dd>
                  <kbd className="font-[inherit] text-muted">
                    {keyHint(key)}
                  </kbd>
                </dd>
              </div>
            ),
        )}
      </dl>
    </ModalDialog>
  );
}

import {ModalDialog} from '../components/ModalDialog';
import {useEditor} from '../editor/context';

export function StartOverDialog({onClose}: {onClose: () => void}) {
  const editor = useEditor();
  return (
    <ModalDialog label="Start over" onClose={onClose}>
      <div className="px-3 py-2">
        <h2 className="text-[16px] font-semibold">Start over?</h2>
        <p className="mt-2">
          This erases the title, the lyrics and the scratchpad. You cannot undo
          it.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Keep writing
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              editor.startOver();
              onClose();
            }}
          >
            Erase everything
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

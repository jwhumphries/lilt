import {use, useLayoutEffect, useRef} from 'react';
import type {MouseEvent, ReactNode} from 'react';
import {EditorContext} from '../editor/context';

interface ModalDialogProps {
  label: string;
  onClose: () => void;
  children: ReactNode;
}

/** Open while it is rendered. Then the focus goes back to where it was. */
export function ModalDialog({label, onClose, children}: ModalDialogProps) {
  const editor = use(EditorContext);
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (!(opener instanceof HTMLElement)) return;
      // The browser has focused it, but can leave the caret in the dialog.
      opener.blur();
      // Vim's `:` prompt goes away when it loses the focus.
      if (opener.isConnected) opener.focus();
      else editor?.focus();
    };
  }, [editor]);

  function onMouseDown(event: MouseEvent) {
    if (event.target !== ref.current) return;
    event.preventDefault();
    onClose();
  }

  return (
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions -- Escape is the key for it
    <dialog
      ref={ref}
      aria-label={label}
      className="mx-auto mt-[14vh] w-[min(520px,92vw)] border-2 border-base-300 bg-raised text-base-content"
      onMouseDown={onMouseDown}
      // Closed by the time the next key arrives, unlike with `onClose` alone.
      onCancel={onClose}
      onClose={() => {
        // StrictMode closes and reopens it before this event arrives.
        if (!ref.current?.open) onClose();
      }}
    >
      {/* Fills the dialog, so a press on the dialog itself is outside it. */}
      <div className="p-2">{children}</div>
    </dialog>
  );
}

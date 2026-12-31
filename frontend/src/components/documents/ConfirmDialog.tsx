import type {ReactNode} from 'react';
import {ModalDialog} from '../ModalDialog';

interface ConfirmDialogProps {
  title: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function ConfirmDialog({
  title,
  confirm,
  cancel,
  onConfirm,
  onClose,
  children,
}: ConfirmDialogProps) {
  return (
    <ModalDialog label={title} onClose={onClose}>
      <div className="px-3 py-2">
        <h2 className="text-[16px] font-semibold wrap-anywhere">{title}</h2>
        <p className="mt-2">{children}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {cancel}
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            {confirm}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}

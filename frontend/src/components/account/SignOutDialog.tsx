import {ConfirmDialog} from '../documents/ConfirmDialog';

interface SignOutDialogProps {
  onConfirm: () => void;
  onClose: () => void;
}

export function SignOutDialog({onConfirm, onClose}: SignOutDialogProps) {
  return (
    <ConfirmDialog
      title="Sign out with unsaved text?"
      cancel="Stay signed in"
      confirm="Sign out"
      onClose={onClose}
      onConfirm={onConfirm}
    >
      Some of your text has not reached the server yet. If you sign out now, it
      is only in this browser until you sign in here again.
    </ConfirmDialog>
  );
}

import {useState} from 'react';
import {useRemovePassword} from '../../api/account';
import {ConfirmDialog} from '../documents/ConfirmDialog';
import {isStatus, whyNot} from './problems';
import {textLink} from './textLink';

export function RemovePassword({onRemoved}: {onRemoved: () => void}) {
  const {mutate, isPending, error} = useRemovePassword();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button
        type="button"
        className={textLink}
        aria-disabled={isPending}
        onClick={() => {
          if (!isPending) setAsking(true);
        }}
      >
        Remove password
      </button>
      {error && (
        <p role="alert" className="text-error">
          {isStatus(error, 409)
            ? 'Your password is your only way to sign in. Add a passkey first, then remove it.'
            : whyNot(error)}
        </p>
      )}
      {asking && (
        <ConfirmDialog
          title="Remove your password?"
          cancel="Keep it"
          confirm="Remove"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            mutate(undefined, {onSuccess: onRemoved});
          }}
        >
          From then on you sign in with a passkey.
        </ConfirmDialog>
      )}
    </>
  );
}

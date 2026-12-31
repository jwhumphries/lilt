import {useLayoutEffect, useRef, useState} from 'react';
import {useDeleteAccount} from '../../api/account';
import type {User} from '../../api/types';
import {dropHeldOf} from '../../storage/heldText';
import {ModalDialog} from '../ModalDialog';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, isStatus, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

interface DeleteAccountDialogProps {
  user: User;
  onDeleted: () => void;
  onClose: () => void;
}

export function DeleteAccountDialog({
  user,
  onDeleted,
  onClose,
}: DeleteAccountDialogProps) {
  const deleteAccount = useDeleteAccount();
  const emailRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const mismatch = `Type ${user.email} to delete your account.`;
  const {form, busy, problem, problemOf} = useSubmit({
    check: () =>
      firstProblem({
        email: email.trim().toLowerCase() === user.email ? '' : mismatch,
      }),
    send: async () => {
      await deleteAccount.mutateAsync(email);
      dropHeldOf(user.id);
      onDeleted();
    },
    explain: error =>
      isStatus(error, 422)
        ? {
            field: 'email',
            text: 'That is not the email of this account now. Reload the page.',
          }
        : {text: `Your account was not deleted. ${whyNot(error)}`},
  });

  useLayoutEffect(() => emailRef.current?.focus(), []);

  return (
    <ModalDialog label="Delete account" onClose={onClose}>
      <form {...form} className="space-y-4 px-3 py-2">
        <h2 className="text-[16px] font-semibold">Delete your account?</h2>
        <p>
          This erases your account and every document in it. You cannot undo it.
        </p>
        <Field
          ref={emailRef}
          label={`Type ${user.email} to confirm`}
          type="email"
          autoComplete="off"
          value={email}
          problem={problemOf('email')}
          onText={setEmail}
        />
        <FormProblem problem={problem} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Keep my account
          </button>
          <SubmitButton label="Delete everything" busy={busy} />
        </div>
      </form>
    </ModalDialog>
  );
}

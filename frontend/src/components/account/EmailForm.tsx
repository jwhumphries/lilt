import {useState} from 'react';
import {useUpdateMe} from '../../api/account';
import type {User} from '../../api/types';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {emailProblem, firstProblem, isStatus, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

interface EmailFormProps {
  user: User;
  /** A new address, until its link is opened. */
  waiting: string | null;
  onWaiting: (email: string | null) => void;
}

export function EmailForm({user, waiting, onWaiting}: EmailFormProps) {
  const updateMe = useUpdateMe();
  const [edited, setEdited] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const email = edited ?? user.email;
  const {form, busy, done, problem, problemOf} = useSubmit({
    check: () =>
      firstProblem({
        email:
          emailProblem(email) ||
          // Sending it would cancel a change that waits for its link.
          (normal(email) === user.email
            ? 'This is your address already. Type the new one.'
            : ''),
      }),
    send: async () => {
      const now = await updateMe.mutateAsync({email});
      const isNew = now.email === normal(email);
      setChanged(isNew);
      onWaiting(isNew ? null : normal(email));
      setEdited(null);
    },
    explain: error => {
      if (isStatus(error, 409)) {
        return {
          field: 'email',
          text: 'That email belongs to another account. Use a different one.',
        };
      }
      return {
        field: isStatus(error, 422) ? 'email' : undefined,
        text: whyNot(error),
      };
    },
  });

  return (
    <form {...form} className="space-y-4">
      <Field
        label="Your email"
        type="email"
        autoComplete="email"
        value={email}
        problem={problemOf('email')}
        onText={setEdited}
      />
      <FormProblem problem={problem} />
      <SubmitButton label="Change email" busy={busy} />
      <p role="status" className="wrap-anywhere empty:hidden">
        {waiting
          ? `We sent a link to ${waiting}. Your email stays ${user.email} until you open it.`
          : done && changed && 'Your email is changed.'}
      </p>
    </form>
  );
}

/** As the server stores it. */
function normal(email: string) {
  return email.trim().toLowerCase();
}

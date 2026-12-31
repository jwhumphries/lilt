import {useState} from 'react';
import {useRequestReset} from '../../api/account';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {emailProblem, firstProblem, isStatus, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useFirstFocus} from './useFirstFocus';
import {useSubmit} from './useSubmit';

export function ResetForm() {
  const requestReset = useRequestReset();
  const firstRef = useFirstFocus();
  const [email, setEmail] = useState('');
  const {form, busy, done, problem, problemOf} = useSubmit({
    check: () => firstProblem({email: emailProblem(email)}),
    send: () => requestReset.mutateAsync(email),
    explain: error => ({
      field: isStatus(error, 422) ? 'email' : undefined,
      text: whyNot(error),
    }),
  });

  return (
    <form {...form} className="max-w-[360px] space-y-4">
      <p>We will send you a link to choose a new password.</p>
      <Field
        ref={firstRef}
        label="Email"
        type="email"
        autoComplete="username"
        value={email}
        problem={problemOf('email')}
        onText={setEmail}
      />
      <FormProblem problem={problem} />
      <SubmitButton
        label={done ? 'Send it again' : 'Send the link'}
        busy={busy}
      />
      <p role="status">
        {done &&
          `If ${email.trim()} has an account, a link is on its way. It works once, for one hour.`}
      </p>
    </form>
  );
}

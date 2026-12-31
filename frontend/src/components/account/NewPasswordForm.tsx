import {useState} from 'react';
import {useConfirmReset} from '../../api/account';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, isStatus, passwordProblem, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useFirstFocus} from './useFirstFocus';
import {useSubmit} from './useSubmit';

interface NewPasswordFormProps {
  token: string;
  onDone: () => void;
  onDeadLink: () => void;
}

export function NewPasswordForm({
  token,
  onDone,
  onDeadLink,
}: NewPasswordFormProps) {
  const confirmReset = useConfirmReset();
  const firstRef = useFirstFocus();
  const [password, setPassword] = useState('');
  const {form, busy, problem, problemOf} = useSubmit({
    check: () => firstProblem({password: passwordProblem(password)}),
    send: async () => {
      await confirmReset.mutateAsync({token, password});
      onDone();
    },
    explain: error => {
      if (isStatus(error, 400)) onDeadLink();
      return {text: whyNot(error)};
    },
  });

  return (
    <form {...form} className="max-w-[360px] space-y-4">
      <Field
        ref={firstRef}
        label="New password"
        hint="At least 8 characters."
        type="password"
        autoComplete="new-password"
        value={password}
        problem={problemOf('password')}
        onText={setPassword}
      />
      <FormProblem problem={problem} />
      <SubmitButton label="Save the password" busy={busy} />
    </form>
  );
}

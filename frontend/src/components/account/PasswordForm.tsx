import {useState} from 'react';
import {useSetPassword} from '../../api/account';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, isStatus, passwordProblem, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

interface PasswordFormProps {
  email: string;
  hasPassword: boolean;
  onSaved: () => void;
}

export function PasswordForm({email, hasPassword, onSaved}: PasswordFormProps) {
  const savePassword = useSetPassword();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const {form, busy, problem, problemOf} = useSubmit({
    check: () =>
      firstProblem({
        current: hasPassword && !current ? 'Type your current password.' : '',
        password: passwordProblem(password),
      }),
    send: async () => {
      await savePassword.mutateAsync(
        hasPassword ? {current, password} : {password},
      );
      setCurrent('');
      setPassword('');
      onSaved();
    },
    explain: error =>
      isStatus(error, 403)
        ? {field: 'current', text: 'That is not your current password.'}
        : {text: whyNot(error)},
  });

  return (
    <form {...form} className="space-y-4">
      {/* Tells password managers whose password this is. */}
      <input
        hidden
        readOnly
        type="text"
        autoComplete="username"
        value={email}
      />
      {hasPassword && (
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          problem={problemOf('current')}
          onText={setCurrent}
        />
      )}
      <Field
        label="New password"
        hint="At least 8 characters."
        type="password"
        autoComplete="new-password"
        value={password}
        problem={problemOf('password')}
        onText={setPassword}
      />
      <FormProblem problem={problem} />
      <SubmitButton
        label={hasPassword ? 'Change password' : 'Set password'}
        busy={busy}
      />
    </form>
  );
}

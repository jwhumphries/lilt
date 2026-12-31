import {useState} from 'react';
import {useSignIn} from '../../api/account';
import {isPasskeyCancelled, usePasskeySignIn} from '../../api/passkeys';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {canUsePasskeys} from './canUsePasskeys';
import {emailProblem, firstProblem, isStatus, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useFirstFocus} from './useFirstFocus';
import {useSubmit} from './useSubmit';

export function LoginForm() {
  const signIn = useSignIn();
  const passkey = usePasskeySignIn();
  const firstRef = useFirstFocus();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const byPassword = useSubmit({
    check: () =>
      firstProblem({
        email: emailProblem(email),
        password: password ? '' : 'Type your password.',
      }),
    send: () => signIn.mutateAsync({email, password}),
    explain: error =>
      isStatus(error, 401)
        ? {
            field: 'password',
            text: 'Wrong email or password. Check both, then try again.',
          }
        : {text: whyNot(error)},
  });
  const byPasskey = useSubmit({
    send: () => passkey.mutateAsync(),
    explain: error =>
      isPasskeyCancelled(error) ? null : {text: whyNot(error)},
  });

  return (
    <div className="max-w-[360px] space-y-3">
      <form {...byPassword.form} className="space-y-4">
        <Field
          ref={firstRef}
          label="Email"
          type="email"
          autoComplete="username"
          value={email}
          problem={byPassword.problemOf('email')}
          onText={setEmail}
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          problem={byPassword.problemOf('password')}
          onText={setPassword}
        />
        <FormProblem problem={byPassword.problem} />
        <SubmitButton label="Sign in" busy={byPassword.busy} />
      </form>
      {canUsePasskeys() && (
        <form {...byPasskey.form} className="space-y-3">
          <button
            type="submit"
            aria-disabled={byPasskey.busy}
            className="btn btn-ghost -ml-4 aria-disabled:opacity-60"
          >
            Use a passkey
          </button>
          <FormProblem problem={byPasskey.problem} />
        </form>
      )}
    </div>
  );
}

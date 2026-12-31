import {useState} from 'react';
import {useSignUp} from '../../api/account';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {
  emailProblem,
  firstProblem,
  isStatus,
  nameProblem,
  passwordProblem,
  whyNot,
} from './problems';
import {SubmitButton} from './SubmitButton';
import {useFirstFocus} from './useFirstFocus';
import {useSubmit} from './useSubmit';

export function SignupForm() {
  const signUp = useSignUp();
  const firstRef = useFirstFocus();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const {form, busy, problem, problemOf} = useSubmit({
    check: () =>
      firstProblem({
        name: nameProblem(displayName),
        email: emailProblem(email),
        password: passwordProblem(password),
      }),
    send: () => signUp.mutateAsync({displayName, email, password}),
    explain: error => {
      if (isStatus(error, 409)) {
        return {
          field: 'email',
          text: 'That email already has an account. Sign in, or use another.',
        };
      }
      // The name and password have passed the same checks here.
      const field = isStatus(error, 422) ? 'email' : undefined;
      return {field, text: whyNot(error)};
    },
  });

  return (
    <form {...form} className="max-w-[360px] space-y-4">
      <Field
        ref={firstRef}
        label="Name"
        type="text"
        autoComplete="name"
        value={displayName}
        problem={problemOf('name')}
        onText={setDisplayName}
      />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        value={email}
        problem={problemOf('email')}
        onText={setEmail}
      />
      <Field
        label="Password"
        hint="At least 8 characters."
        type="password"
        autoComplete="new-password"
        value={password}
        problem={problemOf('password')}
        onText={setPassword}
      />
      <FormProblem problem={problem} />
      <SubmitButton label="Make an account" busy={busy} />
    </form>
  );
}

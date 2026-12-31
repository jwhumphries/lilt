import {useState} from 'react';
import {isPasskeyCancelled, useAddPasskey} from '../../api/passkeys';
import type {Passkey} from '../../api/types';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, longNameProblem, whyNot} from './problems';
import type {Problem} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

export function AddPasskey({onAdded}: {onAdded: (passkey: Passkey) => void}) {
  const addPasskey = useAddPasskey();
  const [name, setName] = useState('');
  const {form, busy, problem, problemOf} = useSubmit({
    check: () => firstProblem({name: longNameProblem(name)}),
    send: async () => {
      onAdded(await addPasskey.mutateAsync(name.trim()));
      setName('');
    },
    explain,
  });

  return (
    <form {...form} className="space-y-4">
      <Field
        label="Name for a new passkey"
        hint="Such as the device it is on."
        type="text"
        autoComplete="off"
        value={name}
        problem={problemOf('name')}
        onText={setName}
      />
      <FormProblem problem={problem} />
      <SubmitButton label="Add a passkey" busy={busy} />
    </form>
  );
}

function explain(error: unknown): Problem | null {
  if (isPasskeyCancelled(error)) return null;
  if (error instanceof Error && error.name === 'InvalidStateError') {
    return {
      text: 'This device already has a passkey for your account. You can use that one.',
    };
  }
  return {text: whyNot(error)};
}

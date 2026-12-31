import {useState} from 'react';
import {useUpdateMe} from '../../api/account';
import type {User} from '../../api/types';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, nameProblem} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

export function NameForm({user}: {user: User}) {
  const updateMe = useUpdateMe();
  const [edited, setEdited] = useState<string | null>(null);
  const displayName = edited ?? user.displayName;
  const {form, busy, done, problem, problemOf} = useSubmit({
    check: () => firstProblem({name: nameProblem(displayName)}),
    send: async () => {
      await updateMe.mutateAsync({displayName});
      setEdited(null);
    },
  });

  return (
    <form {...form} className="space-y-4">
      <Field
        label="Your name"
        type="text"
        autoComplete="name"
        value={displayName}
        problem={problemOf('name')}
        onText={setEdited}
      />
      <FormProblem problem={problem} />
      <SubmitButton label="Save name" busy={busy} />
      <p role="status" className="empty:hidden">
        {done && 'Your name is saved.'}
      </p>
    </form>
  );
}

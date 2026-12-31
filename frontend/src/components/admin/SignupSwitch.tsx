import {useSetSignups} from '../../api/admin';
import type {SignupState} from '../../api/admin';
import {whyFailed} from '../documents/problems';
import {count} from './format';

export function SignupSwitch({signups}: {signups: SignupState}) {
  const {mutate, isPending, variables, error} = useSetSignups();
  const open = isPending ? variables : signups.open;
  const full = signups.today >= signups.limit;

  return (
    <>
      <label className="flex w-fit cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          role="switch"
          aria-label="New sign-ups"
          className="toggle checked:border-primary checked:text-primary"
          checked={open}
          disabled={signups.locked || isPending}
          onChange={() => mutate(!open)}
        />
        {open ? 'Open' : 'Closed'}
      </label>
      <p className="text-muted">
        {signups.locked
          ? 'Closed in the server’s settings (LILT_SIGNUPS_OPEN).'
          : `${count(signups.today)} of ${count(signups.limit)} today.${full ? ' Closed until tomorrow.' : ''}`}
      </p>
      {error && (
        <p role="alert">Sign-ups were not changed. {whyFailed(error)}</p>
      )}
    </>
  );
}

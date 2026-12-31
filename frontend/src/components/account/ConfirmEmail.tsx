import {useResendVerification} from '../../api/account';
import {useMe} from '../../api/me';
import {FormProblem} from './FormProblem';
import {isStatus, whyNot} from './problems';
import {useSubmit} from './useSubmit';

export function ConfirmEmail({email}: {email: string}) {
  const resend = useResendVerification();
  const {refetch} = useMe();
  const {form, busy, done, problem} = useSubmit({
    send: () => resend.mutateAsync(),
    explain: error => {
      // Confirmed in the meantime, which the fresh answer shows.
      if (isStatus(error, 409)) void refetch();
      return {text: whyNot(error)};
    },
  });

  return (
    <form {...form} className="space-y-3">
      <p className="wrap-anywhere">
        <strong>Confirm your email.</strong> Open the link we sent to {email}.
        It lasts a day.
      </p>
      <button
        type="submit"
        aria-disabled={busy}
        className="btn aria-disabled:opacity-60"
      >
        Send the link again
      </button>
      <FormProblem problem={problem} />
      <p role="status" className="empty:hidden">
        {done && 'Sent. Only the newest link works.'}
      </p>
    </form>
  );
}

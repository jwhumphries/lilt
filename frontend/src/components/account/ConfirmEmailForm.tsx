import {useVerifyEmail} from '../../api/account';
import {FormProblem} from './FormProblem';
import {isStatus, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

export type LinkState = 'open' | 'done' | 'dead' | 'taken';

interface ConfirmEmailFormProps {
  token: string;
  onSettled: (state: LinkState) => void;
}

export function ConfirmEmailForm({token, onSettled}: ConfirmEmailFormProps) {
  const verifyEmail = useVerifyEmail();
  const {form, busy, problem} = useSubmit({
    send: async () => {
      await verifyEmail.mutateAsync(token);
      onSettled('done');
    },
    explain: error => {
      if (isStatus(error, 400)) onSettled('dead');
      if (isStatus(error, 409)) onSettled('taken');
      return {text: whyNot(error)};
    },
  });

  return (
    <form {...form} className="max-w-[460px] space-y-6 text-[16px]">
      <p>
        Somebody used this email address for a Lilt account. If it was not you,
        close this page.
      </p>
      <FormProblem problem={problem} />
      <SubmitButton label="Confirm this email address" busy={busy} />
    </form>
  );
}

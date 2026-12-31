import {useState} from 'react';
import {AccountPage} from '../components/account/AccountPage';
import {NewPasswordForm} from '../components/account/NewPasswordForm';
import {Outcome} from '../components/account/Outcome';
import {useLinkToken} from '../components/account/useLinkToken';
import {PageLink} from '../components/PageLink';

export function NewPasswordPage() {
  const token = useLinkToken();
  const [state, setState] = useState<'open' | 'done' | 'dead'>('open');

  return (
    <AccountPage title="Choose a new password">
      {state === 'done' ? (
        <Outcome>
          <p>
            Your password is changed. This account is signed out everywhere.
          </p>
          <PageLink to="/login" className="btn btn-primary">
            Sign in
          </PageLink>
        </Outcome>
      ) : state === 'dead' || !token ? (
        <Outcome>
          <p>
            {token
              ? 'This link has expired or was already used.'
              : 'This page needs the link from your email. Open that link again, or ask for a new one.'}
          </p>
          <PageLink to="/reset" className="btn btn-primary">
            Send a new link
          </PageLink>
        </Outcome>
      ) : (
        <NewPasswordForm
          token={token}
          onDone={() => setState('done')}
          onDeadLink={() => setState('dead')}
        />
      )}
    </AccountPage>
  );
}

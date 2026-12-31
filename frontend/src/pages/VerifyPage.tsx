import {useState} from 'react';
import {useMe} from '../api/me';
import {AccountPage} from '../components/account/AccountPage';
import {ConfirmEmailForm} from '../components/account/ConfirmEmailForm';
import type {LinkState} from '../components/account/ConfirmEmailForm';
import {Outcome} from '../components/account/Outcome';
import {useLinkToken} from '../components/account/useLinkToken';
import {PageLink} from '../components/PageLink';

const outcomes = {
  done: 'Your email address is confirmed.',
  dead: 'This link has expired or was already used. You can ask for a new one in Settings.',
  taken:
    'That address belongs to another account now. Use another one in Settings.',
  missing:
    'This page needs the link from your email. Open that link again, or ask for a new one in Settings.',
};

export function VerifyPage() {
  const token = useLinkToken();
  const {data: user} = useMe();
  const [state, setState] = useState<LinkState>('open');

  if (state === 'open' && token) {
    return (
      <AccountPage title="Confirm your email">
        <ConfirmEmailForm token={token} onSettled={setState} />
      </AccountPage>
    );
  }
  const next = state === 'done' ? '/' : '/settings';
  return (
    <AccountPage title="Confirm your email">
      <Outcome>
        <p>{outcomes[state === 'open' ? 'missing' : state]}</p>
        <PageLink to={user ? next : '/login'} className="btn btn-primary">
          {!user
            ? 'Sign in'
            : state === 'done'
              ? 'Back to writing'
              : 'Open Settings'}
        </PageLink>
      </Outcome>
    </AccountPage>
  );
}

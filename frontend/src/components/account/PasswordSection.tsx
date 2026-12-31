import {useState} from 'react';
import type {User} from '../../api/types';
import {Notice} from './Notice';
import {PasswordForm} from './PasswordForm';
import {RemovePassword} from './RemovePassword';
import {SettingsSection} from './SettingsSection';

interface PasswordSectionProps {
  user: User;
  hasPassword: boolean;
  /** Says whether an email change was waiting, which this has cancelled. */
  onSaved: () => boolean;
}

export function PasswordSection({
  user,
  hasPassword,
  onSaved,
}: PasswordSectionProps) {
  const [notice, setNotice] = useState('');

  function saved() {
    const cancelled = onSaved()
      ? ' The change of your email is cancelled. Ask for it again.'
      : '';
    setNotice(
      `Your password is saved. You are signed out everywhere else.${cancelled}`,
    );
  }

  return (
    <SettingsSection title="Password">
      {!hasPassword && <p>You have no password. You sign in with a passkey.</p>}
      <PasswordForm
        email={user.email}
        hasPassword={hasPassword}
        onSaved={saved}
      />
      <Notice text={notice} about={hasPassword} />
      {hasPassword && (
        <RemovePassword
          onRemoved={() => setNotice('Your password is removed.')}
        />
      )}
    </SettingsSection>
  );
}

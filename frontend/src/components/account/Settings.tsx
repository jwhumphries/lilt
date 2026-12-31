import {useState} from 'react';
import {useFeatures} from '../../api/account';
import {useLogins} from '../../api/passkeys';
import type {User} from '../../api/types';
import {LoadProblem} from '../documents/LoadProblem';
import {ConfirmEmail} from './ConfirmEmail';
import {DeleteAccountSection} from './DeleteAccountSection';
import {EmailForm} from './EmailForm';
import {Loading} from './Loading';
import {NameForm} from './NameForm';
import {PasskeysSection} from './PasskeysSection';
import {PasswordSection} from './PasswordSection';
import {SettingsSection} from './SettingsSection';
import {SignOutSection} from './SignOutSection';

interface SettingsProps {
  user: User;
  onDeleted: () => void;
}

export function Settings({user, onDeleted}: SettingsProps) {
  const {data: features} = useFeatures();
  const {data: logins, error, refetch} = useLogins();
  const [asked, setAsked] = useState<string | null>(null);
  const waiting = asked === user.email ? null : asked;

  return (
    <>
      <SettingsSection title="Name">
        <NameForm user={user} />
      </SettingsSection>
      <SettingsSection title="Email">
        {/* Only the newest link works, and that is the new address's. */}
        {!user.emailVerified && features?.email && !waiting && (
          <ConfirmEmail email={user.email} />
        )}
        <EmailForm user={user} waiting={waiting} onWaiting={setAsked} />
      </SettingsSection>
      {logins ? (
        <>
          <PasswordSection
            user={user}
            hasPassword={logins.hasPassword}
            onSaved={() => {
              setAsked(null);
              return waiting !== null;
            }}
          />
          <PasskeysSection passkeys={logins.passkeys} />
        </>
      ) : (
        <SettingsSection title="Password and passkeys">
          {error ? (
            <LoadProblem
              what="These did not load."
              error={error}
              onRetry={() => void refetch()}
            />
          ) : (
            <Loading />
          )}
        </SettingsSection>
      )}
      <SignOutSection userId={user.id} />
      <DeleteAccountSection user={user} onDeleted={onDeleted} />
    </>
  );
}

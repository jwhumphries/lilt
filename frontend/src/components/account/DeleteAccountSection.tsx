import {useState} from 'react';
import type {User} from '../../api/types';
import {DeleteAccountDialog} from './DeleteAccountDialog';
import {SettingsSection} from './SettingsSection';

interface DeleteAccountSectionProps {
  user: User;
  onDeleted: () => void;
}

export function DeleteAccountSection({
  user,
  onDeleted,
}: DeleteAccountSectionProps) {
  const [asking, setAsking] = useState(false);
  return (
    <SettingsSection title="Delete account">
      <p>Deletes your account and every document in it.</p>
      <button type="button" className="btn" onClick={() => setAsking(true)}>
        Delete account
      </button>
      {asking && (
        <DeleteAccountDialog
          user={user}
          onDeleted={onDeleted}
          onClose={() => setAsking(false)}
        />
      )}
    </SettingsSection>
  );
}

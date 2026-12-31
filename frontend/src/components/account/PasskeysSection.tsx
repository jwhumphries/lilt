import {useState} from 'react';
import {useDeletePasskey} from '../../api/passkeys';
import type {Passkey} from '../../api/types';
import {useNow} from '../../hooks/useNow';
import {ConfirmDialog} from '../documents/ConfirmDialog';
import {AddPasskey} from './AddPasskey';
import {canUsePasskeys} from './canUsePasskeys';
import {Notice} from './Notice';
import {PasskeyRow} from './PasskeyRow';
import {isStatus, whyNot} from './problems';
import {RenamePasskey} from './RenamePasskey';
import {SettingsSection} from './SettingsSection';

interface OpenDialog {
  name: 'rename' | 'remove';
  passkey: Passkey;
}

export function PasskeysSection({passkeys}: {passkeys: Passkey[]}) {
  const now = useNow();
  const remove = useDeletePasskey();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [notice, setNotice] = useState('');

  function onRemove({id, name}: Passkey) {
    setDialog(null);
    setNotice('');
    remove.mutate(id, {
      onSuccess: () => setNotice(`“${name}” is removed.`),
    });
  }

  return (
    <SettingsSection title="Passkeys">
      <p>
        A passkey signs you in with your device’s screen lock, without a
        password.
      </p>
      {passkeys.length > 0 && (
        <ul aria-label="Passkeys">
          {passkeys.map(passkey => (
            <PasskeyRow
              key={passkey.id}
              passkey={passkey}
              now={now}
              onRename={() => {
                setNotice('');
                setDialog({name: 'rename', passkey});
              }}
              onRemove={() => {
                if (!remove.isPending) setDialog({name: 'remove', passkey});
              }}
            />
          ))}
        </ul>
      )}
      <Notice text={notice} about={passkeys} />
      {remove.error && (
        <p role="alert" className="text-error">
          {whyNotRemoved(remove.error)}
        </p>
      )}
      {canUsePasskeys() ? (
        <AddPasskey onAdded={({name}) => setNotice(`“${name}” is added.`)} />
      ) : (
        <p>This browser cannot make passkeys.</p>
      )}
      {dialog?.name === 'rename' && (
        <RenamePasskey
          passkey={dialog.passkey}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.name === 'remove' && (
        <ConfirmDialog
          title={`Remove “${dialog.passkey.name}”?`}
          cancel="Keep it"
          confirm="Remove"
          onClose={() => setDialog(null)}
          onConfirm={() => onRemove(dialog.passkey)}
        >
          It will no longer sign you in. Your device may go on offering it until
          you delete it there too.
        </ConfirmDialog>
      )}
    </SettingsSection>
  );
}

function whyNotRemoved(error: unknown) {
  if (isStatus(error, 409)) {
    return 'This passkey is your only way to sign in. Set a password or add another passkey first.';
  }
  return isStatus(error, 404)
    ? 'That passkey was removed already.'
    : whyNot(error);
}

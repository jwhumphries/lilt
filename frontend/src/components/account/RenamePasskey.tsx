import {useLayoutEffect, useRef, useState} from 'react';
import {useRenamePasskey} from '../../api/passkeys';
import type {Passkey} from '../../api/types';
import {ModalDialog} from '../ModalDialog';
import {Field} from './Field';
import {FormProblem} from './FormProblem';
import {firstProblem, isStatus, nameProblem, whyNot} from './problems';
import {SubmitButton} from './SubmitButton';
import {useSubmit} from './useSubmit';

interface RenamePasskeyProps {
  passkey: Passkey;
  onClose: () => void;
}

export function RenamePasskey({passkey, onClose}: RenamePasskeyProps) {
  const rename = useRenamePasskey();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(passkey.name);
  const {form, busy, problem, problemOf} = useSubmit({
    check: () => firstProblem({name: nameProblem(name)}),
    send: async () => {
      await rename.mutateAsync({id: passkey.id, name: name.trim()});
      onClose();
    },
    explain: error => ({
      text: isStatus(error, 404)
        ? 'This passkey has been removed somewhere else.'
        : whyNot(error),
    }),
  });

  useLayoutEffect(() => {
    nameRef.current?.focus();
    nameRef.current?.select();
  }, []);

  return (
    <ModalDialog label="Rename passkey" onClose={onClose}>
      <form {...form} className="space-y-4 px-3 py-2">
        <h2 className="text-[16px] font-semibold">Rename passkey</h2>
        <Field
          ref={nameRef}
          label="Name"
          type="text"
          autoComplete="off"
          value={name}
          problem={problemOf('name')}
          onText={setName}
        />
        <FormProblem problem={problem} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton label="Save" busy={busy} />
        </div>
      </form>
    </ModalDialog>
  );
}

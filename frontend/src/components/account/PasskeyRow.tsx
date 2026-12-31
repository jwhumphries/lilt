import type {Passkey} from '../../api/types';
import {updatedText} from '../documents/updatedText';
import {textLink} from './textLink';

interface PasskeyRowProps {
  passkey: Passkey;
  now: Date;
  onRename: () => void;
  onRemove: () => void;
}

export function PasskeyRow({
  passkey: {name, lastUsedAt},
  now,
  onRename,
  onRemove,
}: PasskeyRowProps) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-5 gap-y-1 border-b-2 border-base-300 py-3 first:pt-0">
      <span className="min-w-[160px] flex-1">
        <span className="block text-[16px] font-semibold wrap-anywhere">
          {name}
        </span>
        <span className="font-body text-muted lining-nums tabular-nums">
          {lastUsedAt
            ? `Last used: ${updatedText(lastUsedAt, now)}`
            : 'Never used'}
        </span>
      </span>
      <button
        type="button"
        aria-label={`Rename ${name}`}
        className={textLink}
        onClick={onRename}
      >
        Rename
      </button>
      <button
        type="button"
        aria-label={`Remove ${name}`}
        className={textLink}
        onClick={onRemove}
      >
        Remove
      </button>
    </li>
  );
}

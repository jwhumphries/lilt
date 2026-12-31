import {useId} from 'react';
import type {ComponentProps} from 'react';

interface FieldProps extends Omit<ComponentProps<'input'>, 'onChange'> {
  label: string;
  hint?: string;
  problem?: string;
  onText: (text: string) => void;
}

export function Field({label, hint, problem, onText, ...input}: FieldProps) {
  const id = useId();
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(
    Boolean,
  );

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        aria-invalid={problem !== undefined}
        aria-describedby={described.join(' ') || undefined}
        className="input mt-1 w-full text-[16px]"
        onChange={event => onText(event.target.value)}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-muted">
          {hint}
        </p>
      )}
      {problem && (
        <p id={`${id}-problem`} role="alert" className="mt-1 text-error">
          {problem}
        </p>
      )}
    </div>
  );
}

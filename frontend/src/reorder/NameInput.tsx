import {useEffect, useEffectEvent, useRef} from 'react';
import type {KeyboardEvent} from 'react';

interface NameInputProps {
  name: string;
  /** Null leaves things as they were. `refocus` when a key ended it. */
  onDone: (name: string | null, refocus: boolean) => void;
}

export function NameInput({name, onDone}: NameInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);

  function finish(value: string | null, refocus: boolean) {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(value, refocus);
  }

  const keepTyped = useEffectEvent((typed: string) => {
    if (typed !== name) finish(typed, false);
  });

  useEffect(() => {
    const input = ref.current!;
    input.focus();
    input.select();
    input.scrollIntoView({block: 'nearest'});
    // Switching to Write removes the input without a blur.
    return () => keepTyped(input.value);
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') finish(event.currentTarget.value, true);
    else if (event.key === 'Escape') finish(null, true);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <input
      ref={ref}
      type="text"
      aria-label="Stanza name"
      placeholder="Name"
      autoComplete="off"
      defaultValue={name}
      className="block w-full scroll-my-6 pb-1 bg-transparent px-[14px] text-[16px] outline-none placeholder:text-muted"
      onKeyDown={onKeyDown}
      onBlur={event => finish(event.currentTarget.value, false)}
    />
  );
}

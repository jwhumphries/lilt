import {useEffect, useRef} from 'react';

/** For the first input of a page that is only a form. */
export function useFirstFocus() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

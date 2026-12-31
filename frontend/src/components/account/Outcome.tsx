import {useEffect, useRef} from 'react';
import type {ReactNode} from 'react';

/** Takes the place of a form, and its focus, so that it is read out. */
export function Outcome({children}: {children: ReactNode}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="max-w-[460px] space-y-6 text-[16px] outline-none"
    >
      {children}
    </div>
  );
}

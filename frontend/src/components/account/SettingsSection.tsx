import {useId} from 'react';
import type {ReactNode} from 'react';

interface SettingsSectionProps {
  title: string;
  children: ReactNode;
}

export function SettingsSection({title, children}: SettingsSectionProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[200px_minmax(0,1fr)] gap-x-5 gap-y-4 border-t-2 border-base-300 py-7 narrow:grid-cols-1"
    >
      <h2 id={id} className="text-[19px] leading-tight font-semibold">
        {title}
      </h2>
      <div className="max-w-[460px] space-y-4">{children}</div>
    </section>
  );
}

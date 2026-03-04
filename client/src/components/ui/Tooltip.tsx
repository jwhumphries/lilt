import type {ReactNode} from 'react';

interface Props {
  content: string;
  children: ReactNode;
}

export function Tooltip({content, children}: Props) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="invisible absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-text px-2 py-1 text-xs text-surface shadow-lg group-hover:visible group-focus-within:visible"
      >
        {content}
      </span>
    </span>
  );
}

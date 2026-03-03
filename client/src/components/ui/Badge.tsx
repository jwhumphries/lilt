import type {ReactNode} from 'react';

interface Props {
  color?: string;
  children: ReactNode;
  className?: string;
}

export function Badge({color, children, className = ''}: Props) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
      style={color ? {backgroundColor: color, color: 'white'} : undefined}
    >
      {children}
    </span>
  );
}

import type {HTMLAttributes, ReactNode} from 'react';

type Padding = 'sm' | 'md' | 'lg';

interface Props extends HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  padding?: Padding;
  children: ReactNode;
}

const paddingClasses: Record<Padding, string> = {
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-8',
};

export function Card({
  hoverable = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}: Props) {
  return (
    <div
      className={`rounded-lg border border-border bg-surface ${paddingClasses[padding]} ${
        hoverable
          ? 'cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm hover:bg-surface-hover'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

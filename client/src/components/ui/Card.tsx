import type {HTMLAttributes, ReactNode} from 'react';

type Padding = 'sm' | 'md' | 'lg';

interface Props extends HTMLAttributes<HTMLElement> {
  hoverable?: boolean;
  padding?: Padding;
  href?: string;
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
  href,
  onClick,
  children,
  ...rest
}: Props) {
  const cls = `rounded-lg border border-border bg-surface ${paddingClasses[padding]} ${
    hoverable
      ? 'cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm hover:bg-surface-hover'
      : ''
  } ${className}`;

  if (href) {
    return (
      <a href={href} className={cls} onClick={onClick} {...rest}>
        {children}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <div className={cls} {...rest}>
      {children}
    </div>
  );
}

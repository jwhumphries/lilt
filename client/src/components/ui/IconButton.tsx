import type {ButtonHTMLAttributes, ReactNode} from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  size?: 'sm' | 'md';
  variant?: 'ghost' | 'default';
  children: ReactNode;
}

const sizeClasses = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
};

export function IconButton({
  size = 'md',
  variant = 'ghost',
  className = '',
  children,
  ...rest
}: Props) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-full transition-colors ${sizeClasses[size]} ${
        variant === 'ghost'
          ? 'text-text-muted hover:bg-surface-hover hover:text-text'
          : 'bg-surface border border-border text-text-muted hover:text-text'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

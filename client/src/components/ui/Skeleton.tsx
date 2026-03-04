interface Props {
  variant?: 'text' | 'card' | 'circle';
  width?: string;
  height?: string;
  className?: string;
}

export function Skeleton({
  variant = 'text',
  width,
  height,
  className = '',
}: Props) {
  const base = 'animate-pulse rounded bg-border/50';

  const variantClasses = {
    text: 'h-4 w-full',
    card: 'h-24 w-full rounded-lg',
    circle: 'h-10 w-10 rounded-full',
  };

  return (
    <div
      className={`${base} ${variantClasses[variant]} ${className}`}
      style={{width, height}}
    />
  );
}

import type {MouseEvent, ReactNode} from 'react';
import {Link} from 'react-router';
import {usePageNavigate} from '../hooks/usePageNavigate';

interface PageLinkProps {
  to: string;
  className?: string;
  children: ReactNode;
}

export function PageLink({to, className, children}: PageLinkProps) {
  const navigate = usePageNavigate();

  function onClick(event: MouseEvent) {
    const newTab =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.button !== 0 || newTab) return;
    event.preventDefault();
    navigate(to);
  }

  return (
    <Link to={to} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

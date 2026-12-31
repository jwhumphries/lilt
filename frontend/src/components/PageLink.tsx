import type {MouseEvent, Ref} from 'react';
import {Link} from 'react-router';
import type {LinkProps} from 'react-router';
import {usePageNavigate} from '../hooks/usePageNavigate';

interface PageLinkProps extends LinkProps {
  to: string;
  ref?: Ref<HTMLAnchorElement>;
}

export function PageLink({to, onClick, ...props}: PageLinkProps) {
  const navigate = usePageNavigate();

  function followLink(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const newTab =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.button !== 0 || newTab) return;
    event.preventDefault();
    navigate(to);
  }

  return <Link {...props} to={to} onClick={followLink} />;
}

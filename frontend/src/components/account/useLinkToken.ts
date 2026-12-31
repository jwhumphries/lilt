import {useEffect, useState} from 'react';
import {useLocation, useNavigate} from 'react-router';

/** The token of an emailed link, which leaves the address and the history. */
export function useLinkToken(): string {
  const {pathname, search} = useLocation();
  const navigate = useNavigate();
  const [token] = useState(
    () => new URLSearchParams(search).get('token') ?? '',
  );
  useEffect(() => {
    if (search) void navigate(pathname, {replace: true});
  }, [navigate, pathname, search]);
  return token;
}

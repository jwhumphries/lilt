import type {ReactNode} from 'react';
import {Navigate} from 'react-router';
import {useMe} from '../../api/me';
import {useForgetLastUser} from '../../api/session';
import {AccountPage} from './AccountPage';
import {Loading} from './Loading';

interface SignedOutPageProps {
  title: string;
  children: ReactNode;
}

/** For getting in. Whoever is in, or gets in here, goes on to write. */
export function SignedOutPage({title, children}: SignedOutPageProps) {
  const {data: user, isLoading} = useMe();
  useForgetLastUser();
  if (user) return <Navigate to="/" replace />;
  return (
    <AccountPage title={title}>
      {isLoading ? <Loading /> : children}
    </AccountPage>
  );
}

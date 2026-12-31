import {Outlet, useLocation} from 'react-router';
import {useMe} from '../api/me';
import {usePageNavigate} from '../hooks/usePageNavigate';
import {useStartPage} from '../hooks/useStartPage';

export function Layout() {
  const {pathname} = useLocation();
  const {data: user} = useMe();
  const navigate = usePageNavigate();
  // Signing in can lead straight here, past the draft's own page.
  useStartPage({
    userId: pathname === '/documents' && user ? user.id : null,
    flush: () => true,
    onOpen: navigate,
  });

  return (
    <main className="shell">
      <Outlet />
    </main>
  );
}

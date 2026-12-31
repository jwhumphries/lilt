import {lazy, Suspense} from 'react';
import {useFreshMe} from '../api/me';
import {LoadProblem} from '../components/documents/LoadProblem';
import {NotFoundPage} from './NotFoundPage';

const AdminPage = lazy(async () => {
  const {AdminPage} = await import('./AdminPage');
  return {default: AdminPage};
});

/** For everyone but the admin there is no such page. */
export function AdminRoute() {
  const {data: user, error, refetch} = useFreshMe();

  if (user?.admin) {
    return (
      <Suspense fallback={<div className="page" />}>
        <AdminPage />
      </Suspense>
    );
  }
  if (user !== undefined) return <NotFoundPage />;
  return (
    <div className="page">
      {error && (
        <LoadProblem
          what="This page did not load."
          error={error}
          onRetry={() => void refetch()}
        />
      )}
    </div>
  );
}

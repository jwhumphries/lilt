import {useState} from 'react';
import {Navigate} from 'react-router';
import {useFreshMe} from '../api/me';
import {AccountPage} from '../components/account/AccountPage';
import {Loading} from '../components/account/Loading';
import {Outcome} from '../components/account/Outcome';
import {Settings} from '../components/account/Settings';
import {LoadProblem} from '../components/documents/LoadProblem';
import {PageLink} from '../components/PageLink';

export function SettingsPage() {
  const {data: user, error, refetch} = useFreshMe();
  const [deleted, setDeleted] = useState(false);

  if (deleted) {
    return (
      <AccountPage title="Settings" wide>
        <Outcome>
          <p>Your account and its documents are deleted.</p>
          <PageLink to="/" className="btn btn-primary">
            Back to writing
          </PageLink>
        </Outcome>
      </AccountPage>
    );
  }
  if (user === null) return <Navigate to="/login" replace />;
  return (
    <AccountPage title="Settings" wide>
      {user && (
        <Settings
          key={user.id}
          user={user}
          onDeleted={() => setDeleted(true)}
        />
      )}
      {!user && !error && <Loading />}
      {!user && error && (
        <LoadProblem
          what="Your settings did not load."
          error={error}
          onRetry={() => void refetch()}
        />
      )}
    </AccountPage>
  );
}

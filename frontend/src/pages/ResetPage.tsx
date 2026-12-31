import {useFeatures} from '../api/account';
import {AccountPage} from '../components/account/AccountPage';
import {Loading} from '../components/account/Loading';
import {ResetForm} from '../components/account/ResetForm';
import {textLink} from '../components/account/textLink';
import {LoadProblem} from '../components/documents/LoadProblem';
import {PageLink} from '../components/PageLink';

export function ResetPage() {
  const {data: features, error, refetch} = useFeatures();
  return (
    <AccountPage title="Reset your password">
      {features?.email && <ResetForm />}
      {features?.email === false && (
        <p className="text-[16px]">
          This server cannot send email, so it cannot reset passwords.
        </p>
      )}
      {!features && !error && <Loading />}
      {!features && error && (
        <LoadProblem
          what="This page did not load."
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      <p className="mt-8">
        <PageLink to="/login" className={textLink}>
          Back to sign in
        </PageLink>
      </p>
    </AccountPage>
  );
}

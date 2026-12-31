import {useFeatures} from '../api/account';
import {Loading} from '../components/account/Loading';
import {SignedOutPage} from '../components/account/SignedOutPage';
import {SignupForm} from '../components/account/SignupForm';
import {textLink} from '../components/account/textLink';
import {LoadProblem} from '../components/documents/LoadProblem';
import {PageLink} from '../components/PageLink';

export function SignupPage() {
  const {data: features, error, refetch} = useFeatures();
  return (
    <SignedOutPage title="Make an account">
      {features?.signups && <SignupForm />}
      {features?.signups === false && (
        <p className="text-[16px]">
          New accounts are closed for now. You can still write without one.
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
          Sign in instead
        </PageLink>
      </p>
    </SignedOutPage>
  );
}

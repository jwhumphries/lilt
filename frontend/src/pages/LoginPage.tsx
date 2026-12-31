import {useFeatures} from '../api/account';
import {LoginForm} from '../components/account/LoginForm';
import {SignedOutPage} from '../components/account/SignedOutPage';
import {textLink} from '../components/account/textLink';
import {PageLink} from '../components/PageLink';

export function LoginPage() {
  const {data: features} = useFeatures();
  return (
    <SignedOutPage title="Sign in">
      <LoginForm />
      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
        {features?.signups && (
          <PageLink to="/signup" className={textLink}>
            Make an account
          </PageLink>
        )}
        {features?.email && (
          <PageLink to="/reset" className={textLink}>
            Forgot your password?
          </PageLink>
        )}
      </div>
    </SignedOutPage>
  );
}

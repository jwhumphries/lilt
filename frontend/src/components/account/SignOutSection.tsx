import {useRef, useState} from 'react';
import {useSignOut} from '../../api/account';
import {leavesText} from '../../storage/leavesText';
import {whyNot} from './problems';
import {SettingsSection} from './SettingsSection';
import {SignOutDialog} from './SignOutDialog';

export function SignOutSection({userId}: {userId: number}) {
  const signOut = useSignOut();
  const busyRef = useRef(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');

  async function run(sure: boolean) {
    setAsking(false);
    setProblem('');
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      // Once nobody is signed in, the page leaves by itself.
      if (sure || !(await leavesText(userId))) await signOut.mutateAsync();
      else setAsking(true);
    } catch (error) {
      setProblem(`You are still signed in. ${whyNot(error)}`);
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <SettingsSection title="Sign out">
      <button type="button" className="btn" onClick={() => void run(false)}>
        Sign out
      </button>
      {problem && (
        <p role="alert" className="text-error">
          {problem}
        </p>
      )}
      {asking && (
        <SignOutDialog
          onClose={() => setAsking(false)}
          onConfirm={() => void run(true)}
        />
      )}
    </SettingsSection>
  );
}

import {whyNot} from '../components/account/problems';
import {leavesText} from '../storage/leavesText';
import type {AppContext} from './app';
import type {Command} from './registry';

export const accountCommands: Command[] = [
  {
    id: 'account.signIn',
    label: 'Sign in',
    bar: 'corner',
    when: isSignedOut,
    run: ({nav}) => nav?.open('/login'),
  },
  {
    id: 'account.signUp',
    label: 'Sign up',
    when: app => isSignedOut(app) && app.nav?.signups === true,
    run: ({nav}) => nav?.open('/signup'),
  },
  {
    id: 'account.settings',
    label: 'Settings',
    when: isSignedIn,
    run: ({nav}) => nav?.open('/settings'),
  },
  {
    id: 'account.admin',
    label: 'Admin',
    when: ({nav}) => nav?.user?.admin ?? false,
    run: ({nav}) => nav?.open('/admin'),
  },
  {
    id: 'account.signOut',
    label: 'Sign out',
    when: isSignedIn,
    run: app => void signOut(app),
  },
];

/** Signs out, whatever is unsaved, and leaves the page. */
export async function leave({nav, editor}: AppContext) {
  try {
    await nav?.signOut();
    nav?.open('/login');
  } catch (error) {
    editor.notify(`You are still signed in. ${whyNot(error)}`);
  }
}

async function signOut(app: AppContext) {
  const user = app.nav?.user;
  if (!user) return;
  app.editor.saveNow();
  if (await leavesText(user.id)) app.show({dialog: 'signOut'});
  else await leave(app);
}

function isSignedOut({nav, store}: AppContext) {
  // Text that waits for a sign-in has its own command for it.
  return nav?.user === null && store.state.needs !== 'signIn';
}

function isSignedIn({nav}: AppContext) {
  return Boolean(nav?.user);
}

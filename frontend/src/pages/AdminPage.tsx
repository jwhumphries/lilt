import {AccountPage} from '../components/account/AccountPage';
import {Admin} from '../components/admin/Admin';

export function AdminPage() {
  return (
    <AccountPage title="Admin" wide>
      <Admin />
    </AccountPage>
  );
}

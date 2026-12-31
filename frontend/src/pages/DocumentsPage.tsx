import {Navigate} from 'react-router';
import {useMe} from '../api/me';
import {Documents} from '../components/documents/Documents';

export function DocumentsPage() {
  const {data: user} = useMe();
  return user === null ? <Navigate to="/login" replace /> : <Documents />;
}

import {useCallback} from 'react';
import {useNavigate} from 'react-router';
import {runTransition} from '../lib/transition';

export function usePageNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: string) => {
      runTransition({kind: 'page', render: () => void navigate(to)});
    },
    [navigate],
  );
}

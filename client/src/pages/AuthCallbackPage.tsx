import {useEffect, useRef} from 'react';
import {useNavigate} from 'react-router-dom';
import {exchangeOAuthCode} from '../api/auth';
import {useAuthStore} from '../store/authStore';

export default function AuthCallbackPage() {
  const setAuth = useAuthStore(s => s.setAuth);
  const navigate = useNavigate();
  const hasRun = useRef(false);

  useEffect(() => {
    if (hasRun.current) return;
    hasRun.current = true;

    const code = new URLSearchParams(window.location.search).get('code');
    if (!code) {
      void navigate('/login?error=oauth_failed');
      return;
    }

    exchangeOAuthCode(code)
      .then(({token, user}) => {
        setAuth(token, user);
        void navigate('/documents');
      })
      .catch(() => {
        void navigate('/login?error=oauth_failed');
      });
  }, [navigate, setAuth]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <p className="text-gray-400 text-sm">Signing in…</p>
    </div>
  );
}

import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {login} from '../api/auth';
import {useAuthStore} from '../store/authStore';
import AuthLayout from '../components/AuthLayout';
import AuthSocialPlaceholder from '../components/AuthSocialPlaceholder';
import {Button, Input} from '../components/ui';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setAuth = useAuthStore(s => s.setAuth);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const {token, user} = await login({email, password});
      setAuth(token, user);
      void navigate('/documents');
    } catch {
      setError('Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-6">
        <h2 className="font-display text-xl font-bold">Welcome back</h2>
        <p className="mt-1 text-sm text-text-muted">
          Enter your details to sign in.
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          id="login-email"
          label="Email"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="poet@example.com"
          autoComplete="username"
          required
        />

        <Input
          id="login-password"
          label="Password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="••••••••"
          autoComplete="current-password"
          required
        />

        <Button
          type="submit"
          loading={loading}
          fullWidth
          className="mt-1 font-bold"
        >
          {loading ? 'Signing in\u2026' : 'Sign in'}
        </Button>
      </form>

      <AuthSocialPlaceholder />

      <p className="mt-6 text-center text-sm text-text-muted">
        Don&apos;t have an account?{' '}
        <Link
          to="/signup"
          className="font-semibold text-primary hover:text-primary-hover"
        >
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
}

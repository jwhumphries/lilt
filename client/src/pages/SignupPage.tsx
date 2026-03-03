import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {signup} from '../api/auth';
import {useAuthStore} from '../store/authStore';
import AuthLayout from '../components/AuthLayout';

export default function SignupPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setAuth = useAuthStore(s => s.setAuth);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const {token, user} = await signup({
        email,
        password,
        username,
        display_name: displayName,
      });
      setAuth(token, user);
      void navigate('/documents');
    } catch {
      setError(
        'Could not create account. Please check your details and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="mb-6">
        <h2 className="font-display text-xl font-bold">Create your account</h2>
        <p className="mt-1 text-sm text-[var(--color-text-muted)]">
          Start writing in seconds.
        </p>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-sm text-[var(--color-danger)]">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-display-name" className="text-sm font-medium">
            Display name
          </label>
          <input
            id="signup-display-name"
            type="text"
            value={displayName}
            onChange={e => setDisplayName(e.target.value)}
            autoComplete="name"
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-username" className="text-sm font-medium">
            Username
          </label>
          <input
            id="signup-username"
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            autoComplete="username"
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="poet@example.com"
            autoComplete="email"
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            required
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-password" className="text-sm font-medium">
            Password
          </label>
          <input
            id="signup-password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-1 rounded-lg bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[var(--color-primary)]/15 transition-all hover:from-[var(--color-accent-hover)] hover:to-[var(--color-primary-hover)] active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Creating account\u2026' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-[var(--color-text-muted)]">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

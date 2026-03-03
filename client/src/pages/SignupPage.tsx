import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {signup} from '../api/auth';
import {useAuthStore} from '../store/authStore';

const POETRY_LINES = [
  'I sing the body electric',
  'Hope is the thing with feathers',
  'I wandered lonely as a cloud',
  'Shall I compare thee to a summer\u2019s day?',
  'The woods are lovely, dark and deep',
];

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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 20% 30%, rgba(109, 40, 217, 0.08) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(13, 148, 136, 0.06) 0%, transparent 50%)',
        }}
      />
      <div className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-8 rotate-[-8deg] scale-125 opacity-[0.04]">
        {POETRY_LINES.map(line => (
          <p
            key={line}
            className="font-display whitespace-nowrap text-6xl italic"
          >
            {line}
          </p>
        ))}
      </div>

      <div className="relative z-10 flex w-full max-w-[440px] flex-col items-center">
        <h1
          className="font-display mb-1 text-6xl font-black italic tracking-tighter"
          style={{
            background: 'linear-gradient(135deg, #6d28d9, #8b5cf6)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          Lilt
        </h1>
        <p className="font-body mb-8 text-[var(--color-text-muted)]">
          Where words find their rhythm.
        </p>

        <div className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold">
              Create your account
            </h2>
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
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Display name</span>
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Username</span>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Email</span>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="poet@example.com"
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                required
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Password</span>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                required
              />
            </label>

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
        </div>
      </div>
    </div>
  );
}

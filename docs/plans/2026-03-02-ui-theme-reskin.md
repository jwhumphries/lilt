# UI Theme & Reskin Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Establish a muted violet + teal color theme system with Fraunces/Lora typography and reskin the entire app — login, signup, documents page, and editor.

**Architecture:** CSS custom properties define semantic color tokens in `index.css`. All components reference these tokens via Tailwind arbitrary values or direct CSS. Fonts are self-hosted via `@fontsource-variable` npm packages. The login page gets a centered-card layout with styled gradient background and poetry watermark.

**Tech Stack:** Tailwind CSS v4, @fontsource-variable/fraunces, @fontsource-variable/lora, React

---

### Task 1: Install fonts and set up theme tokens

**Files:**
- Modify: `client/package.json` (add font deps)
- Modify: `client/src/index.css` (font imports + CSS custom properties)

**Step 1: Install font packages**

Run: `cd client && bun add @fontsource-variable/fraunces @fontsource-variable/lora`

**Step 2: Set up index.css with font imports and theme tokens**

Replace `client/src/index.css` with:

```css
/* Local fonts — must be before @import "tailwindcss" */
@import '@fontsource-variable/fraunces';
@import '@fontsource-variable/lora';

@import 'tailwindcss';

:root {
  /* Typography */
  --font-display: 'Fraunces Variable', Georgia, serif;
  --font-body: 'Lora Variable', Georgia, serif;

  /* Colors — muted violet + teal */
  --color-primary: #6d28d9;
  --color-primary-hover: #5b21b6;
  --color-primary-light: #f5f3ff;
  --color-accent: #0d9488;
  --color-accent-hover: #0f766e;
  --color-bg: #f8f7fa;
  --color-surface: #ffffff;
  --color-border: #e5e2eb;
  --color-text: #2d2a3e;
  --color-text-muted: #7c7891;
  --color-danger: #dc2626;
}

body {
  font-family: var(--font-body);
  color: var(--color-text);
  background-color: var(--color-bg);
}

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-display);
}

/* Utility classes for font families */
.font-display {
  font-family: var(--font-display);
}

.font-body {
  font-family: var(--font-body);
}
```

**Step 3: Run lint to verify**

Run: `just check`
Expected: PASS

**Step 4: Commit**

```
feat: add Fraunces/Lora fonts and color theme tokens
```

---

### Task 2: Reskin LoginPage

**Files:**
- Modify: `client/src/pages/LoginPage.tsx`

**Step 1: Rewrite LoginPage with new design**

The login page gets:
- Styled background with subtle radial gradients (violet + teal at very low opacity)
- Faded poetry watermark lines (rotated, pointer-events-none)
- "Lilt" wordmark in Fraunces italic with violet gradient text
- Tagline in Lora
- White card with soft shadow and border
- Clean inputs with `--color-bg` background tint
- Teal-to-violet gradient CTA button
- "Or continue with" divider
- Google + GitHub OAuth buttons (disabled, with "Coming soon" labels)
- "Don't have an account? Sign up" link

Replace `client/src/pages/LoginPage.tsx` with:

```tsx
import {useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {login} from '../api/auth';
import {useAuthStore} from '../store/authStore';

const POETRY_LINES = [
  'I sing the body electric',
  'Hope is the thing with feathers',
  'I wandered lonely as a cloud',
  'Shall I compare thee to a summer\u2019s day?',
  'The woods are lovely, dark and deep',
];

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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      {/* Background gradients */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 20% 30%, rgba(109, 40, 217, 0.08) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(13, 148, 136, 0.06) 0%, transparent 50%)',
        }}
      />

      {/* Poetry watermark */}
      <div className="pointer-events-none absolute inset-0 flex select-none flex-col items-center justify-center gap-8 rotate-[-8deg] scale-125 opacity-[0.04]">
        {POETRY_LINES.map(line => (
          <p key={line} className="font-display whitespace-nowrap text-6xl italic">
            {line}
          </p>
        ))}
      </div>

      <div className="relative z-10 flex w-full max-w-[440px] flex-col items-center">
        {/* Wordmark */}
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

        {/* Card */}
        <div className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="mb-6">
            <h2 className="font-display text-xl font-bold">Welcome back</h2>
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">
              Enter your details to sign in.
            </p>
          </div>

          {error && (
            <p role="alert" className="mb-4 text-sm text-[var(--color-danger)]">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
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
                placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2.5 text-sm placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
                required
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 rounded-lg bg-gradient-to-r from-[var(--color-accent)] to-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[var(--color-primary)]/15 transition-all hover:from-[var(--color-accent-hover)] hover:to-[var(--color-primary-hover)] active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Signing in\u2026' : 'Sign in'}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-border)]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[var(--color-surface)] px-2 text-[var(--color-text-muted)]">
                Or continue with
              </span>
            </div>
          </div>

          {/* OAuth buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled
              className="flex items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] opacity-60"
              title="Coming soon"
            >
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
              </svg>
              Google
            </button>
            <button
              type="button"
              disabled
              className="flex items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] opacity-60"
              title="Coming soon"
            >
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
              GitHub
            </button>
          </div>

          <p className="mt-6 text-center text-sm text-[var(--color-text-muted)]">
            Don&apos;t have an account?{' '}
            <Link
              to="/signup"
              className="font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
            >
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
```

**Step 2: Run lint + tests**

Run: `just check`
Expected: PASS

**Step 3: Commit**

```
feat: reskin LoginPage with themed card layout and OAuth buttons
```

---

### Task 3: Reskin SignupPage

**Files:**
- Modify: `client/src/pages/SignupPage.tsx`

**Step 1: Rewrite SignupPage with matching design**

Same background/branding as login, 4-field form, matching styles. Replace `client/src/pages/SignupPage.tsx` with:

```tsx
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
          <p key={line} className="font-display whitespace-nowrap text-6xl italic">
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
                placeholder="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"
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
```

**Step 2: Run lint + tests**

Run: `just check`
Expected: PASS

**Step 3: Commit**

```
feat: reskin SignupPage with themed card layout
```

---

### Task 4: Reskin DocumentsPage

**Files:**
- Modify: `client/src/pages/DocumentsPage.tsx`

**Step 1: Update DocumentsPage styles**

Replace all hardcoded gray/indigo Tailwind classes with theme token references. Key changes:
- `bg-gray-50` → remove (body already has `--color-bg`)
- `bg-white` → `bg-[var(--color-surface)]`
- `border-b` → `border-b border-[var(--color-border)]`
- `text-gray-*` → `text-[var(--color-text)]` / `text-[var(--color-text-muted)]`
- `bg-indigo-600` → `bg-[var(--color-primary)]` with matching hover
- `hover:border-indigo-300` → `hover:border-[var(--color-primary)]`
- Header "Lilt" gets `font-display italic tracking-tighter` and violet color
- "New document" button gets the same gradient style as login CTA
- Document card hover gets `--color-primary-light` background

The full file is a rewrite of the className strings only — all logic stays identical. Here are the specific class replacements:

**Header (line 58):** `bg-white border-b px-6 py-4` → `bg-[var(--color-surface)] border-b border-[var(--color-border)] px-6 py-4`

**Header h1 (line 59):** `text-xl font-semibold` → `font-display text-xl font-bold italic tracking-tight text-[var(--color-primary)]`

**User display (line 61):** `text-sm text-gray-500` → `text-sm text-[var(--color-text-muted)]`

**Sign out button (line 65-66):** `text-sm text-gray-500 hover:text-gray-700` → `text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]`

**Page wrapper (line 57):** `min-h-screen bg-gray-50` → `min-h-screen`

**Error text (line 74):** `text-red-500 text-sm mb-4` → `text-[var(--color-danger)] text-sm mb-4`

**"New document" button (line 80-81):** `bg-indigo-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50` → `bg-[var(--color-primary)] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[var(--color-primary-hover)] disabled:opacity-50`

**Loading text (line 88):** `text-gray-400 text-sm` → `text-[var(--color-text-muted)] text-sm`

**Empty state (line 90):** `text-center py-16 text-gray-400` → `text-center py-16 text-[var(--color-text-muted)]`

**"Create your first" link (line 93-94):** `text-indigo-600 text-sm hover:underline` → `text-[var(--color-primary)] text-sm hover:underline`

**DocumentCard li (line 137):** `bg-white border rounded-lg px-5 py-4 flex items-center justify-between cursor-pointer hover:border-indigo-300 transition-colors` → `bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-5 py-4 flex items-center justify-between cursor-pointer hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary-light)] transition-colors`

**Doc title (line 140):** `font-medium text-sm` → `font-display font-medium text-sm`

**Doc meta (line 141):** `text-xs text-gray-400 mt-0.5` → `text-xs text-[var(--color-text-muted)] mt-0.5`

**Delete button normal (line 151-153):** Replace `text-gray-400 hover:text-red-500` with `text-[var(--color-text-muted)] hover:text-[var(--color-danger)]` and `bg-red-100 text-red-600 font-medium` with `bg-red-100 text-[var(--color-danger)] font-medium`

**Step 2: Run lint + tests**

Run: `just check`
Expected: PASS

**Step 3: Commit**

```
feat: reskin DocumentsPage with theme tokens
```

---

### Task 5: Reskin ModeBar and EditorPage

**Files:**
- Modify: `client/src/components/editor/ModeBar.tsx`
- Modify: `client/src/pages/EditorPage.tsx`

**Step 1: Update ModeBar styles**

Key changes in `ModeBar.tsx`:
- Header: `bg-white border-b` → `bg-[var(--color-surface)] border-b border-[var(--color-border)]`
- "← Documents" link: `text-gray-400 hover:text-gray-600` → `text-[var(--color-text-muted)] hover:text-[var(--color-text)]`
- Document title: `text-gray-800` → `text-[var(--color-text)]`
- Mode toggle container: `bg-gray-100` → `bg-[var(--color-bg)]`
- Active mode button: `bg-white text-gray-900 shadow-sm font-medium` → `bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm font-medium`
- Inactive mode button: `text-gray-500 hover:text-gray-700` → `text-[var(--color-text-muted)] hover:text-[var(--color-text)]`
- Save status: `text-gray-400` → `text-[var(--color-text-muted)]`, `text-green-500` → `text-[var(--color-accent)]`, `text-red-500` → `text-[var(--color-danger)]`

**Step 2: Update EditorPage styles**

In `EditorPage.tsx`:
- Loading screen: `bg-gray-50` → remove, `text-gray-400` → `text-[var(--color-text-muted)]`
- Page wrapper: `min-h-screen bg-gray-50` → `min-h-screen`

**Step 3: Run lint + tests**

Run: `just check`
Expected: PASS

**Step 4: Commit**

```
feat: reskin ModeBar and EditorPage with theme tokens
```

---

### Task 6: Reskin editor components

**Files:**
- Modify: `client/src/components/editor/WriteMode.tsx`
- Modify: `client/src/components/editor/StanzaBlock.tsx`
- Modify: `client/src/components/editor/LineEditor.tsx`
- Modify: `client/src/components/editor/OverlayPanel.tsx`
- Modify: `client/src/components/editor/AnalyzeLine.tsx`
- Modify: `client/src/components/editor/ReorderMode.tsx`
- Modify: `client/src/components/editor/SortableStanza.tsx`
- Modify: `client/src/components/editor/SortableLine.tsx`

**Step 1: Update WriteMode**

- Empty-state button text: `text-gray-300` → `text-[var(--color-text-muted)]`
- "+ Add stanza" button: `text-gray-400 hover:text-indigo-600` → `text-[var(--color-text-muted)] hover:text-[var(--color-primary)]`

**Step 2: Update StanzaBlock**

- Stanza title: `text-gray-400` → `text-[var(--color-text-muted)]`
- "Remove stanza" button: `text-gray-300 hover:text-red-400` → `text-[var(--color-text-muted)]/50 hover:text-[var(--color-danger)]`

**Step 3: Update LineEditor**

- Textarea: `text-gray-800` → `text-[var(--color-text)]`, `placeholder:text-gray-300` → `placeholder:text-[var(--color-text-muted)]/50`

**Step 4: Update OverlayPanel**

- Active overlay button: `bg-indigo-600 text-white border-indigo-600` → `bg-[var(--color-primary)] text-white border-[var(--color-primary)]`
- Inactive: `bg-white text-gray-500 border-gray-300 hover:border-indigo-400` → `bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[var(--color-primary)]`

**Step 5: Update AnalyzeLine**

- Gutter text: `text-gray-400` → `text-[var(--color-text-muted)]`
- Word text: `text-gray-800` → `text-[var(--color-text)]`
- Syllable count: `text-indigo-400` → `text-[var(--color-primary)]/60`
- Alliteration highlight: `bg-yellow-100` stays (it's a distinct highlight color, works with the theme)

**Step 6: Update ReorderMode and SortableStanza**

- SortableStanza container: `bg-gray-50 border` → `bg-[var(--color-bg)] border border-[var(--color-border)]`
- Drag handle: `text-gray-300 hover:text-gray-500` → `text-[var(--color-text-muted)]/50 hover:text-[var(--color-text-muted)]`
- Stanza label: `text-gray-400` → `text-[var(--color-text-muted)]`

**Step 7: Update SortableLine** (read file first to see current classes)

**Step 8: Run lint + tests**

Run: `just check`
Expected: PASS

**Step 9: Commit**

```
feat: reskin all editor components with theme tokens
```

---

### Task 7: Final verification

**Step 1: Run full CI**

Run: `just check`
Expected: All 4 jobs pass

**Step 2: Visual check**

Run: `just dev`
Verify:
- Login page shows gradient background, wordmark, styled card, OAuth buttons
- Signup page matches login styling
- Documents page uses themed colors and fonts
- Editor mode bar uses violet active state
- Write mode uses Lora body font
- Analyze mode overlay buttons use themed colors

**Step 3: Commit any remaining tweaks**

# UI Overhaul Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform Lilt's UI from a functional prototype into a polished, production-ready writing tool with consistent theming, dark mode, shared components, and a warm literary aesthetic.

**Architecture:** Design-system-first approach. Build token system and shared components before touching pages. Four phases: (1) Design system, (2) Foundation fixes, (3) Dashboard redesign, (4) Editor redesign. All styling uses Tailwind v4 `@theme` tokens. Dark mode via `data-theme` attribute on `<html>`.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4 (`@theme` + `@tailwindcss/vite`), Zustand, Vitest + React Testing Library, `@dnd-kit`

**Reference design doc:** `docs/plans/2026-03-03-ui-overhaul-design.md`

---

## Phase 1: Design System

### Task 1: Refactor Token System in index.css

**Files:**
- Modify: `client/src/index.css`

**Step 1: Write the new token system**

Replace the entire contents of `client/src/index.css` with:

```css
/* Local fonts — must be before @import "tailwindcss" */
@import '@fontsource-variable/fraunces';
@import '@fontsource-variable/lora';

@import 'tailwindcss';

@theme {
  --font-display: 'Fraunces Variable', Georgia, serif;
  --font-body: 'Lora Variable', Georgia, serif;

  --color-primary: var(--token-primary);
  --color-primary-hover: var(--token-primary-hover);
  --color-primary-light: var(--token-primary-light);
  --color-primary-gradient-end: var(--token-primary-gradient-end);
  --color-accent: var(--token-accent);
  --color-accent-hover: var(--token-accent-hover);
  --color-bg: var(--token-bg);
  --color-surface: var(--token-surface);
  --color-surface-hover: var(--token-surface-hover);
  --color-border: var(--token-border);
  --color-text: var(--token-text);
  --color-text-muted: var(--token-text-muted);
  --color-danger: var(--token-danger);
  --color-danger-light: var(--token-danger-light);
  --color-highlight: var(--token-highlight);

  --color-rhyme-a: var(--token-rhyme-a);
  --color-rhyme-b: var(--token-rhyme-b);
  --color-rhyme-c: var(--token-rhyme-c);
  --color-rhyme-d: var(--token-rhyme-d);
  --color-rhyme-e: var(--token-rhyme-e);
  --color-rhyme-f: var(--token-rhyme-f);
  --color-rhyme-g: var(--token-rhyme-g);
}

[data-theme='light'] {
  --token-primary: #6d28d9;
  --token-primary-hover: #5b21b6;
  --token-primary-light: #f5f3ff;
  --token-primary-gradient-end: #8b5cf6;
  --token-accent: #0d9488;
  --token-accent-hover: #0f766e;
  --token-bg: #f8f7fa;
  --token-surface: #ffffff;
  --token-surface-hover: #f5f3ff;
  --token-border: #e5e2eb;
  --token-text: #2d2a3e;
  --token-text-muted: #7c7891;
  --token-danger: #dc2626;
  --token-danger-light: #fef2f2;
  --token-highlight: #fef3c7;

  --token-rhyme-a: #6366f1;
  --token-rhyme-b: #ec4899;
  --token-rhyme-c: #10b981;
  --token-rhyme-d: #f59e0b;
  --token-rhyme-e: #ef4444;
  --token-rhyme-f: #8b5cf6;
  --token-rhyme-g: #06b6d4;
}

[data-theme='dark'] {
  --token-primary: #a78bfa;
  --token-primary-hover: #c4b5fd;
  --token-primary-light: #2e1065;
  --token-primary-gradient-end: #c4b5fd;
  --token-accent: #2dd4bf;
  --token-accent-hover: #5eead4;
  --token-bg: #1a1625;
  --token-surface: #241f31;
  --token-surface-hover: #2e2841;
  --token-border: #3d3654;
  --token-text: #e8e4f0;
  --token-text-muted: #9f97b3;
  --token-danger: #f87171;
  --token-danger-light: #450a0a;
  --token-highlight: #854d0e;

  --token-rhyme-a: #818cf8;
  --token-rhyme-b: #f472b6;
  --token-rhyme-c: #34d399;
  --token-rhyme-d: #fbbf24;
  --token-rhyme-e: #f87171;
  --token-rhyme-f: #a78bfa;
  --token-rhyme-g: #22d3ee;
}

body {
  font-family: var(--font-body);
  color: var(--color-text);
  background-color: var(--color-bg);
}

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-display);
}
```

**Step 2: Verify the app still renders**

Run: `cd client && bun run dev`

Open in browser — the app should look identical to before (no visual changes yet) because `data-theme="light"` is not yet set on `<html>`. We'll fix that when we build the theme hook. For now, verify the app loads without CSS errors.

**Step 3: Commit**

```bash
git add client/src/index.css
git commit -m "refactor: migrate color tokens to Tailwind v4 @theme with light/dark palettes"
```

---

### Task 2: Create useTheme Hook

**Files:**
- Create: `client/src/hooks/useTheme.ts`
- Create: `client/src/hooks/useTheme.test.ts`

**Step 1: Write the test**

Create `client/src/hooks/useTheme.test.ts`:

```ts
import {renderHook, act} from '@testing-library/react';
import {useTheme, applyTheme, THEME_STORAGE_KEY} from './useTheme';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('defaults to light theme when no stored preference', () => {
  const {result} = renderHook(() => useTheme());
  expect(result.current).toBe('light');
});

test('reads stored theme from localStorage', () => {
  localStorage.setItem(THEME_STORAGE_KEY, 'dark');
  const {result} = renderHook(() => useTheme());
  expect(result.current).toBe('dark');
});

test('applyTheme sets data-theme attribute and persists to localStorage', () => {
  applyTheme('dark');
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run src/hooks/useTheme.test.ts`
Expected: FAIL — module not found

**Step 3: Write the implementation**

Create `client/src/hooks/useTheme.ts`:

```ts
import {useSyncExternalStore} from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'lilt-theme';

function getStoredTheme(): Theme {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function getServerTheme(): Theme {
  return 'light';
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_STORAGE_KEY, theme);
}

function subscribeToTheme(callback: () => void) {
  window.addEventListener('storage', callback);
  return () => window.removeEventListener('storage', callback);
}

export function useTheme() {
  return useSyncExternalStore(subscribeToTheme, getStoredTheme, getServerTheme);
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run src/hooks/useTheme.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/hooks/useTheme.ts client/src/hooks/useTheme.test.ts
git commit -m "feat: add useTheme hook with localStorage persistence and system preference detection"
```

---

### Task 3: Create ThemeSwitcher Component

**Files:**
- Create: `client/src/components/ui/ThemeSwitcher.tsx`
- Create: `client/src/components/ui/ThemeSwitcher.test.tsx`

**Step 1: Write the test**

Create `client/src/components/ui/ThemeSwitcher.test.tsx`:

```tsx
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ThemeSwitcher} from './ThemeSwitcher';

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

test('renders a button with accessible label', () => {
  render(<ThemeSwitcher />);
  expect(
    screen.getByRole('button', {name: /switch to dark mode/i}),
  ).toBeInTheDocument();
});

test('toggles theme on click', async () => {
  render(<ThemeSwitcher />);
  const btn = screen.getByRole('button');
  await userEvent.click(btn);
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run src/components/ui/ThemeSwitcher.test.tsx`
Expected: FAIL — module not found

**Step 3: Write the implementation**

Create `client/src/components/ui/ThemeSwitcher.tsx`:

```tsx
import {useEffect} from 'react';
import {useTheme, applyTheme, THEME_STORAGE_KEY} from '../../hooks/useTheme';

function SunIcon() {
  return (
    <svg
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <circle cx="12" cy="12" r="5" />
      <line x1="12" x2="12" y1="1" y2="3" />
      <line x1="12" x2="12" y1="21" y2="23" />
      <line x1="4.22" x2="5.64" y1="4.22" y2="5.64" />
      <line x1="18.36" x2="19.78" y1="18.36" y2="19.78" />
      <line x1="1" x2="3" y1="12" y2="12" />
      <line x1="21" x2="23" y1="12" y2="12" />
      <line x1="4.22" x2="5.64" y1="19.78" y2="18.36" />
      <line x1="18.36" x2="19.78" y1="5.64" y2="4.22" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

export function ThemeSwitcher() {
  const theme = useTheme();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    window.dispatchEvent(
      new StorageEvent('storage', {key: THEME_STORAGE_KEY}),
    );
  };

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="rounded-full p-2 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
    >
      {isDark ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run src/components/ui/ThemeSwitcher.test.tsx`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/ui/ThemeSwitcher.tsx client/src/components/ui/ThemeSwitcher.test.tsx
git commit -m "feat: add ThemeSwitcher component with sun/moon toggle"
```

---

### Task 4: Create Button Component

**Files:**
- Create: `client/src/components/ui/Button.tsx`
- Create: `client/src/components/ui/Button.test.tsx`

**Step 1: Write the test**

Create `client/src/components/ui/Button.test.tsx`:

```tsx
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi} from 'vitest';
import {Button} from './Button';

test('renders with children', () => {
  render(<Button>Click me</Button>);
  expect(screen.getByRole('button', {name: 'Click me'})).toBeInTheDocument();
});

test('calls onClick when clicked', async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Click</Button>);
  await userEvent.click(screen.getByRole('button'));
  expect(onClick).toHaveBeenCalledOnce();
});

test('renders loading state', () => {
  render(<Button loading>Save</Button>);
  const btn = screen.getByRole('button');
  expect(btn).toBeDisabled();
});

test('applies variant classes', () => {
  const {rerender} = render(<Button variant="danger">Delete</Button>);
  expect(screen.getByRole('button')).toHaveClass('bg-danger');
  rerender(<Button variant="ghost">Cancel</Button>);
  expect(screen.getByRole('button')).not.toHaveClass('bg-danger');
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run src/components/ui/Button.test.tsx`
Expected: FAIL

**Step 3: Write the implementation**

Create `client/src/components/ui/Button.tsx`:

```tsx
import type {ButtonHTMLAttributes, ReactNode} from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary:
    'bg-gradient-to-r from-accent to-primary text-white shadow-lg shadow-primary/15 hover:from-accent-hover hover:to-primary-hover active:scale-[0.98]',
  secondary:
    'bg-surface text-text border border-border hover:bg-surface-hover hover:border-primary/40',
  ghost:
    'bg-transparent text-text-muted hover:bg-surface-hover hover:text-text',
  danger:
    'bg-danger text-white hover:bg-danger/90 active:scale-[0.98]',
};

const sizeClasses: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-6 py-3 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...rest
}: Props) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      )}
      {children}
    </button>
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run src/components/ui/Button.test.tsx`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/ui/Button.tsx client/src/components/ui/Button.test.tsx
git commit -m "feat: add Button component with primary, secondary, ghost, and danger variants"
```

---

### Task 5: Create Input Component

**Files:**
- Create: `client/src/components/ui/Input.tsx`
- Create: `client/src/components/ui/Input.test.tsx`

**Step 1: Write the test**

Create `client/src/components/ui/Input.test.tsx`:

```tsx
import {render, screen} from '@testing-library/react';
import {Input} from './Input';

test('renders with label', () => {
  render(<Input label="Email" id="email" />);
  expect(screen.getByLabelText('Email')).toBeInTheDocument();
});

test('renders error message', () => {
  render(<Input label="Email" id="email" error="Required" />);
  expect(screen.getByText('Required')).toBeInTheDocument();
});

test('passes through input props', () => {
  render(<Input label="Email" id="email" type="email" required />);
  const input = screen.getByLabelText('Email');
  expect(input).toHaveAttribute('type', 'email');
  expect(input).toBeRequired();
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run src/components/ui/Input.test.tsx`
Expected: FAIL

**Step 3: Write the implementation**

Create `client/src/components/ui/Input.tsx`:

```tsx
import type {InputHTMLAttributes} from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Input({label, error, hint, id, className = '', ...rest}: Props) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
      </label>
      <input
        id={id}
        className={`rounded-lg border bg-bg px-3 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 ${error ? 'border-danger' : 'border-border'} ${className}`}
        {...rest}
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      {hint && !error && <p className="text-xs text-text-muted">{hint}</p>}
    </div>
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run src/components/ui/Input.test.tsx`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/ui/Input.tsx client/src/components/ui/Input.test.tsx
git commit -m "feat: add Input component with label, error, and hint support"
```

---

### Task 6: Create Card Component

**Files:**
- Create: `client/src/components/ui/Card.tsx`
- Create: `client/src/components/ui/Card.test.tsx`

**Step 1: Write the test**

Create `client/src/components/ui/Card.test.tsx`:

```tsx
import {render, screen} from '@testing-library/react';
import {Card} from './Card';

test('renders children', () => {
  render(<Card>Content</Card>);
  expect(screen.getByText('Content')).toBeInTheDocument();
});

test('applies hover styles when hoverable', () => {
  render(<Card hoverable>Content</Card>);
  const el = screen.getByText('Content').closest('div');
  expect(el?.className).toContain('hover:');
});
```

**Step 2: Run test to verify it fails**

Run: `cd client && bun run test -- --run src/components/ui/Card.test.tsx`
Expected: FAIL

**Step 3: Write the implementation**

Create `client/src/components/ui/Card.tsx`:

```tsx
import type {HTMLAttributes, ReactNode} from 'react';

type Padding = 'sm' | 'md' | 'lg';

interface Props extends HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
  padding?: Padding;
  children: ReactNode;
}

const paddingClasses: Record<Padding, string> = {
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-8',
};

export function Card({
  hoverable = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}: Props) {
  return (
    <div
      className={`rounded-lg border border-border bg-surface ${paddingClasses[padding]} ${
        hoverable
          ? 'cursor-pointer transition-all hover:border-primary/40 hover:shadow-sm hover:bg-surface-hover'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
```

**Step 4: Run test to verify it passes**

Run: `cd client && bun run test -- --run src/components/ui/Card.test.tsx`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/ui/Card.tsx client/src/components/ui/Card.test.tsx
git commit -m "feat: add Card component with hoverable and padding variants"
```

---

### Task 7: Create IconButton, Badge, Skeleton, and Tooltip Components

**Files:**
- Create: `client/src/components/ui/IconButton.tsx`
- Create: `client/src/components/ui/Badge.tsx`
- Create: `client/src/components/ui/Skeleton.tsx`
- Create: `client/src/components/ui/Tooltip.tsx`
- Create: `client/src/components/ui/index.ts`

**Step 1: Create IconButton**

Create `client/src/components/ui/IconButton.tsx`:

```tsx
import type {ButtonHTMLAttributes, ReactNode} from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  size?: 'sm' | 'md';
  variant?: 'ghost' | 'default';
  children: ReactNode;
}

const sizeClasses = {
  sm: 'h-7 w-7',
  md: 'h-9 w-9',
};

export function IconButton({
  size = 'md',
  variant = 'ghost',
  className = '',
  children,
  ...rest
}: Props) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-full transition-colors ${sizeClasses[size]} ${
        variant === 'ghost'
          ? 'text-text-muted hover:bg-surface-hover hover:text-text'
          : 'bg-surface border border-border text-text-muted hover:text-text'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
```

**Step 2: Create Badge**

Create `client/src/components/ui/Badge.tsx`:

```tsx
import type {ReactNode} from 'react';

interface Props {
  color?: string;
  children: ReactNode;
  className?: string;
}

export function Badge({color, children, className = ''}: Props) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
      style={
        color
          ? {backgroundColor: color, color: 'white'}
          : undefined
      }
    >
      {children}
    </span>
  );
}
```

**Step 3: Create Skeleton**

Create `client/src/components/ui/Skeleton.tsx`:

```tsx
interface Props {
  variant?: 'text' | 'card' | 'circle';
  width?: string;
  height?: string;
  className?: string;
}

export function Skeleton({
  variant = 'text',
  width,
  height,
  className = '',
}: Props) {
  const base = 'animate-pulse rounded bg-border/50';

  const variantClasses = {
    text: 'h-4 w-full',
    card: 'h-24 w-full rounded-lg',
    circle: 'h-10 w-10 rounded-full',
  };

  return (
    <div
      className={`${base} ${variantClasses[variant]} ${className}`}
      style={{width, height}}
    />
  );
}
```

**Step 4: Create Tooltip**

Create `client/src/components/ui/Tooltip.tsx`:

```tsx
import {useState, type ReactNode} from 'react';

interface Props {
  content: string;
  children: ReactNode;
}

export function Tooltip({content, children}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-text px-2 py-1 text-xs text-surface shadow-lg"
        >
          {content}
        </span>
      )}
    </span>
  );
}
```

**Step 5: Create barrel export**

Create `client/src/components/ui/index.ts`:

```ts
export {Button} from './Button';
export {Input} from './Input';
export {Card} from './Card';
export {IconButton} from './IconButton';
export {Badge} from './Badge';
export {Skeleton} from './Skeleton';
export {Tooltip} from './Tooltip';
export {ThemeSwitcher} from './ThemeSwitcher';
```

**Step 6: Run all tests**

Run: `cd client && bun run test -- --run`
Expected: All existing + new tests PASS

**Step 7: Commit**

```bash
git add client/src/components/ui/
git commit -m "feat: add IconButton, Badge, Skeleton, Tooltip, and barrel export for UI components"
```

---

## Phase 2: Foundation Fixes

### Task 8: Fix ProtectedRoute and AuthCallbackPage Hardcoded Colors

**Files:**
- Modify: `client/src/components/ProtectedRoute.tsx:14-20`
- Modify: `client/src/pages/AuthCallbackPage.tsx:32-34`

**Step 1: Update ProtectedRoute**

In `client/src/components/ProtectedRoute.tsx`, replace the loading state (lines 13-21):

Change:
```tsx
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-gray-50 flex items-center justify-center"
      >
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    );
```

To:
```tsx
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-bg flex items-center justify-center"
      >
        <p className="text-text-muted text-sm">Loading…</p>
      </div>
    );
```

**Step 2: Update AuthCallbackPage**

In `client/src/pages/AuthCallbackPage.tsx`, replace lines 32-34:

Change:
```tsx
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <p className="text-gray-400 text-sm">Signing in…</p>
    </div>
```

To:
```tsx
    <div className="min-h-screen bg-bg flex items-center justify-center">
      <p className="text-text-muted text-sm">Signing in…</p>
    </div>
```

**Step 3: Run existing tests**

Run: `cd client && bun run test -- --run src/components/ProtectedRoute.test.tsx`
Expected: PASS

**Step 4: Commit**

```bash
git add client/src/components/ProtectedRoute.tsx client/src/pages/AuthCallbackPage.tsx
git commit -m "fix: replace hardcoded gray classes with theme tokens in loading screens"
```

---

### Task 9: Fix AuthLayout Hardcoded rgba and Shadow

**Files:**
- Modify: `client/src/components/AuthLayout.tsx`

**Step 1: Update AuthLayout**

Replace the entire AuthLayout component to use theme tokens. Key changes:
- Replace hardcoded `rgba(109, 40, 217, 0.08)` background gradients with CSS `color-mix()` using token references
- Replace hardcoded `shadow-[0_8px_30px_rgb(0,0,0,0.04)]` with a theme-aware shadow
- Migrate all `var(--color-*)` to short-form Tailwind tokens

In `client/src/components/AuthLayout.tsx`, replace the background gradient div (lines 19-25):

Change the style prop from:
```tsx
        style={{
          background:
            'radial-gradient(circle at 20% 30%, rgba(109, 40, 217, 0.08) 0%, transparent 50%), radial-gradient(circle at 80% 70%, rgba(13, 148, 136, 0.06) 0%, transparent 50%)',
        }}
```

To:
```tsx
        style={{
          background:
            'radial-gradient(circle at 20% 30%, color-mix(in srgb, var(--color-primary) 8%, transparent) 0%, transparent 50%), radial-gradient(circle at 80% 70%, color-mix(in srgb, var(--color-accent) 6%, transparent) 0%, transparent 50%)',
        }}
```

Then replace the card div class (line 57):

Change:
```tsx
        <div className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
```

To:
```tsx
        <div className="w-full rounded-xl border border-border bg-surface p-8 shadow-[0_8px_30px_color-mix(in_srgb,var(--color-text)_4%,transparent)]">
```

Also update all other `var(--color-*)` references to use the short Tailwind form:
- `text-[var(--color-text-muted)]` → `text-text-muted`
- `text-[var(--color-primary)]` → (keep inline style for gradient clip — can't use Tailwind for this)

**Step 2: Verify visually**

Run: `cd client && bun run dev`
Open login page — should look identical to before.

**Step 3: Commit**

```bash
git add client/src/components/AuthLayout.tsx
git commit -m "fix: replace hardcoded rgba/shadow in AuthLayout with theme-aware color-mix"
```

---

### Task 10: Migrate Auth Pages to Shared Components

**Files:**
- Modify: `client/src/pages/LoginPage.tsx`
- Modify: `client/src/pages/SignupPage.tsx`

**Step 1: Update LoginPage**

Replace `client/src/pages/LoginPage.tsx` to use `Input` and `Button` from the UI library. Also migrate all `var(--color-*)` to short-form Tailwind tokens.

Key changes:
- Import `{Input, Button}` from `'../components/ui'`
- Replace each `<div className="flex flex-col gap-1.5"><label>...<input>` block with `<Input label="..." ... />`
- Replace the gradient `<button>` with `<Button variant="primary" fullWidth loading={loading} type="submit">`
- Replace OAuth buttons with `<Button variant="secondary">` wrapped in `<Tooltip content="Coming soon">`
- Migrate remaining `[var(--color-*)]` references to short-form tokens

The form section should look like:

```tsx
<form onSubmit={handleSubmit} className="flex flex-col gap-4">
  <Input
    label="Email"
    id="login-email"
    type="email"
    value={email}
    onChange={e => setEmail(e.target.value)}
    placeholder="poet@example.com"
    required
  />
  <Input
    label="Password"
    id="login-password"
    type="password"
    value={password}
    onChange={e => setPassword(e.target.value)}
    placeholder="••••••••"
    required
  />
  <Button type="submit" loading={loading} fullWidth className="mt-1">
    {loading ? 'Signing in…' : 'Sign in'}
  </Button>
</form>
```

**Step 2: Update SignupPage**

Same pattern — replace 4 input blocks with `<Input>` components and the submit button with `<Button>`. Also add an OAuth section (copy the divider + OAuth buttons from LoginPage).

**Step 3: Run existing tests**

Run: `cd client && bun run test -- --run src/pages/LoginPage.test.tsx`
Expected: PASS — tests check for labels/roles which the shared components preserve

**Step 4: Commit**

```bash
git add client/src/pages/LoginPage.tsx client/src/pages/SignupPage.tsx
git commit -m "refactor: migrate auth pages to shared Input and Button components"
```

---

### Task 11: Fix AnalyzeMode Rhyme Colors and Alliteration Highlight

**Files:**
- Modify: `client/src/components/editor/AnalyzeMode.tsx:10-18`
- Modify: `client/src/components/editor/AnalyzeLine.tsx:68,87`

**Step 1: Update AnalyzeMode rhyme colors**

In `client/src/components/editor/AnalyzeMode.tsx`, replace the hardcoded `RHYME_COLORS` array (lines 10-18):

Change:
```ts
const RHYME_COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
];
```

To:
```ts
function getRhymeColors(): string[] {
  const style = getComputedStyle(document.documentElement);
  return ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(
    letter => style.getPropertyValue(`--color-rhyme-${letter}`).trim(),
  );
}
```

Then update `computeRhymeScheme` to accept the colors array as a parameter, and call `getRhymeColors()` at the call site (line 99).

**Step 2: Update AnalyzeLine alliteration highlight**

In `client/src/components/editor/AnalyzeLine.tsx`, replace line 68:

Change:
```tsx
                    ? 'bg-yellow-100 rounded px-0.5 text-[var(--color-text)]'
```

To:
```tsx
                    ? 'bg-highlight rounded px-0.5 text-text'
```

Also update the rhyme badge (line 87) — the inline `style` is fine since it uses dynamic computed colors, but update the fallback text:

Change `text-[var(--color-text)]` to `text-text` anywhere it appears.

**Step 3: Run existing tests**

Run: `cd client && bun run test -- --run src/components/editor/AnalyzeMode.test.tsx`
Expected: PASS

**Step 4: Commit**

```bash
git add client/src/components/editor/AnalyzeMode.tsx client/src/components/editor/AnalyzeLine.tsx
git commit -m "fix: replace hardcoded rhyme colors and alliteration highlight with theme tokens"
```

---

### Task 12: Update Default Overlay State

**Files:**
- Modify: `client/src/store/analyzeStore.ts:31-37`

**Step 1: Change defaults**

In `client/src/store/analyzeStore.ts`, change the default overlays (lines 31-37):

Change:
```ts
  overlays: {
    syllablesPerWord: true,
    syllablesPerLine: true,
    wordsPerLine: true,
    rhymeScheme: true,
    alliteration: true,
  },
```

To:
```ts
  overlays: {
    syllablesPerWord: true,
    syllablesPerLine: false,
    wordsPerLine: false,
    rhymeScheme: true,
    alliteration: false,
  },
```

**Step 2: Run tests**

Run: `cd client && bun run test -- --run`
Expected: All PASS

**Step 3: Commit**

```bash
git add client/src/store/analyzeStore.ts
git commit -m "fix: default analyze overlays to syllables and rhyme scheme only"
```

---

### Task 13: Migrate All Remaining var(--color-*) References

**Files:**
- Modify: all files still using `[var(--color-*)]` syntax

**Step 1: Find all remaining instances**

Run: `cd client && grep -r "var(--color-" src/ --include="*.tsx" --include="*.ts" -l`

For each file found, replace `[var(--color-<name>)]` with the short Tailwind form `<name>`. For example:
- `text-[var(--color-text-muted)]` → `text-text-muted`
- `bg-[var(--color-surface)]` → `bg-surface`
- `border-[var(--color-border)]` → `border-border`
- `bg-[var(--color-primary)]` → `bg-primary`
- `text-[var(--color-primary)]` → `text-primary`
- `hover:bg-[var(--color-primary-hover)]` → `hover:bg-primary-hover`
- `bg-[var(--color-bg)]` → `bg-bg`
- `bg-[var(--color-danger)]` → `bg-danger`
- `text-[var(--color-danger)]` → `text-danger`
- `bg-[var(--color-danger-light)]` → `bg-danger-light`
- `bg-[var(--color-primary-light)]` → `bg-primary-light`

**Exception**: Keep `var(--color-*)` in inline `style={}` props where Tailwind classes can't be used (e.g., gradient background clips in AuthLayout).

**Step 2: Run all tests**

Run: `cd client && bun run test -- --run`
Expected: All PASS

**Step 3: Run lint**

Run: `cd client && bun run lint`
Expected: No errors

**Step 4: Commit**

```bash
git add -u client/src/
git commit -m "refactor: migrate all var(--color-*) to Tailwind @theme short-form tokens"
```

---

## Phase 3: Dashboard Redesign

### Task 14: Redesign DocumentsPage Header and Layout

**Files:**
- Modify: `client/src/pages/DocumentsPage.tsx`

**Step 1: Rewrite the DocumentsPage**

Update `DocumentsPage` with:
- Wider layout (`max-w-5xl`)
- Header with ThemeSwitcher
- "Your documents" heading in `font-display`
- Ghost-styled sign out button
- Skeleton loading state
- Rich DocumentCard

Key structural changes to the header (lines 58-73):

```tsx
<header className="border-b border-border bg-surface px-6 py-4 flex items-center justify-between">
  <h1 className="font-display text-xl font-bold italic tracking-tight text-primary">
    Lilt
  </h1>
  <div className="flex items-center gap-3">
    <ThemeSwitcher />
    <span className="text-sm text-text-muted">
      {user?.display_name ?? user?.username}
    </span>
    <Button variant="ghost" size="sm" onClick={handleLogout}>
      Sign out
    </Button>
  </div>
</header>
```

Replace the loading state (lines 91-94) with skeletons:

```tsx
{loading ? (
  <div className="space-y-3">
    {[1, 2, 3].map(i => (
      <Skeleton key={i} variant="card" height="96px" />
    ))}
  </div>
) : /* ... */}
```

**Step 2: Rewrite DocumentCard**

Update the DocumentCard to show description, tags, and use the `Card` component:

```tsx
function DocumentCard({document: doc, onOpen, onDelete}: DocumentCardProps) {
  const [confirming, setConfirming] = useState(false);

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirming) {
      onDelete();
    } else {
      setConfirming(true);
    }
  };

  return (
    <Card hoverable padding="md" onClick={onOpen}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-display text-base font-medium">{doc.title}</p>
          {doc.description && (
            <p className="mt-0.5 truncate text-sm text-text-muted">
              {doc.description}
            </p>
          )}
          {doc.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {doc.tags.map(tag => (
                <Badge key={tag.id} color={tag.color ?? undefined}>
                  {tag.name}
                </Badge>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-text-muted">
            {doc.line_count} {doc.line_count === 1 ? 'line' : 'lines'} ·{' '}
            {doc.word_count} {doc.word_count === 1 ? 'word' : 'words'} · updated{' '}
            {new Date(doc.updated_at).toLocaleDateString()}
          </p>
        </div>
        <button
          onClick={handleDelete}
          onMouseLeave={() => setConfirming(false)}
          onBlur={() => setConfirming(false)}
          className={`shrink-0 text-xs px-2 py-1 rounded transition-colors ${
            confirming
              ? 'bg-danger-light text-danger font-medium'
              : 'text-text-muted hover:text-danger'
          }`}
        >
          {confirming ? 'Confirm delete' : 'Delete'}
        </button>
      </div>
    </Card>
  );
}
```

**Step 3: Run existing tests**

Run: `cd client && bun run test -- --run src/pages/DocumentsPage.test.tsx`
Expected: May need test updates if the test checks for specific text/structure. Adjust as needed.

**Step 4: Commit**

```bash
git add client/src/pages/DocumentsPage.tsx
git commit -m "feat: redesign document dashboard with rich cards, tags, skeletons, and theme toggle"
```

---

## Phase 4: Editor Redesign

### Task 15: Redesign ModeBar

**Files:**
- Modify: `client/src/components/editor/ModeBar.tsx`

**Step 1: Update ModeBar**

Rewrite `ModeBar.tsx` with:
- Back arrow icon button instead of text link
- Document title in `font-display`
- Active mode gets `bg-primary text-white` instead of just surface + shadow
- ThemeSwitcher on the right
- Animated save status

```tsx
import {Link} from 'react-router-dom';
import {useEditorStore} from '../../store/editorStore';
import type {Mode} from '../../store/editorStore';
import {ThemeSwitcher} from '../ui/ThemeSwitcher';

const MODES: Array<{value: Mode; label: string}> = [
  {value: 'write', label: 'Write'},
  {value: 'reorder', label: 'Reorder'},
  {value: 'analyze', label: 'Analyze'},
];

export default function ModeBar() {
  const {document, mode, saveStatus, setMode} = useEditorStore();

  return (
    <header className="border-b border-border bg-surface px-6 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to="/documents"
          className="shrink-0 rounded-full p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label="Back to documents"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </Link>
        <span className="font-display text-sm font-medium text-text truncate">
          {document?.title ?? ''}
        </span>
      </div>

      <div className="flex items-center gap-1 bg-bg rounded-lg p-1 shrink-0">
        {MODES.map(({value, label}) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`text-sm px-3 py-1 rounded-md transition-colors ${
              mode === value
                ? 'bg-primary text-white shadow-sm font-medium'
                : 'text-text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="w-20 text-right">
          {saveStatus === 'saving' && (
            <span className="text-xs text-text-muted animate-pulse">
              Saving…
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-xs text-accent">Saved</span>
          )}
          {saveStatus === 'error' && (
            <span className="text-xs text-danger">Save failed</span>
          )}
        </span>
        <ThemeSwitcher />
      </div>
    </header>
  );
}
```

**Step 2: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 3: Commit**

```bash
git add client/src/components/editor/ModeBar.tsx
git commit -m "feat: redesign ModeBar with icon back button, primary mode tabs, and theme toggle"
```

---

### Task 16: Polish Write Mode Typography

**Files:**
- Modify: `client/src/components/editor/WriteMode.tsx`
- Modify: `client/src/components/editor/StanzaBlock.tsx`
- Modify: `client/src/components/editor/LineEditor.tsx`

**Step 1: Update WriteMode spacing**

In `WriteMode.tsx`, change `space-y-8` to `space-y-10` (line 40) for more generous stanza spacing. Update the "Add stanza" button to use the ghost pattern:

Change line 51:
```tsx
        className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors"
```

To:
```tsx
        className="text-sm text-text-muted hover:text-primary transition-colors opacity-50 hover:opacity-100"
```

Also update the "Start writing…" empty state to match the warm literary feel.

**Step 2: Update StanzaBlock**

In `StanzaBlock.tsx`:
- Keep the `group relative` pattern
- Ensure stanza title uses tokens: `text-xs font-medium text-text-muted uppercase tracking-wide mb-3`
- Update "Remove stanza" button to use tokens

**Step 3: Update LineEditor**

In `LineEditor.tsx`, update the textarea class (line 92):

Change:
```tsx
        className="w-full resize-none bg-transparent text-[var(--color-text)] text-base leading-relaxed focus:outline-none placeholder:text-[var(--color-text-muted)]/50"
```

To:
```tsx
        className="w-full resize-none bg-transparent text-text font-body text-lg leading-relaxed focus:outline-none placeholder:text-text-muted/40"
```

Bump from `text-base` to `text-lg` for the warm literary feel, explicitly set `font-body`.

**Step 4: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/editor/WriteMode.tsx client/src/components/editor/StanzaBlock.tsx client/src/components/editor/LineEditor.tsx
git commit -m "feat: polish write mode with larger typography and generous spacing"
```

---

### Task 17: Polish Analyze Mode

**Files:**
- Modify: `client/src/components/editor/AnalyzeMode.tsx`
- Modify: `client/src/components/editor/AnalyzeLine.tsx`
- Modify: `client/src/components/editor/OverlayPanel.tsx`

**Step 1: Update AnalyzeMode layout**

In `AnalyzeMode.tsx`:
- Update stanza spacing to `space-y-10` to match Write mode
- Use `text-text-muted` for loading text (token form)
- Ensure stanza title styling matches Write mode

**Step 2: Update AnalyzeLine**

In `AnalyzeLine.tsx`:
- Ensure all color references use short tokens
- The `font-body text-lg leading-relaxed` styling should match Write mode's LineEditor
- Update the gutter width and styling for the larger text

**Step 3: Update OverlayPanel**

In `OverlayPanel.tsx`, ensure toggle buttons use tokens:

```tsx
className={`text-xs px-3 py-1 rounded-full border transition-colors ${
  overlays[key]
    ? 'bg-primary text-white border-primary'
    : 'bg-surface text-text-muted border-border hover:border-primary'
}`}
```

**Step 4: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 5: Commit**

```bash
git add client/src/components/editor/AnalyzeMode.tsx client/src/components/editor/AnalyzeLine.tsx client/src/components/editor/OverlayPanel.tsx
git commit -m "feat: polish analyze mode with theme tokens and matched typography"
```

---

### Task 18: Polish Reorder Mode

**Files:**
- Modify: `client/src/components/editor/ReorderMode.tsx`
- Modify: `client/src/components/editor/SortableStanza.tsx`
- Modify: `client/src/components/editor/SortableLine.tsx`

**Step 1: Update SortableStanza**

In `SortableStanza.tsx`, migrate to theme tokens:

```tsx
className="bg-bg border border-border rounded-lg p-3 space-y-1.5"
```

Update drag handle styling:
```tsx
className="text-text-muted/40 hover:text-text-muted cursor-grab active:cursor-grabbing touch-none"
```

Update stanza label:
```tsx
className="text-xs font-medium text-text-muted uppercase tracking-wide"
```

**Step 2: Update SortableLine**

In `SortableLine.tsx`, migrate to theme tokens:

```tsx
className="flex items-center gap-2 bg-surface border border-border rounded-md px-3 py-2 cursor-grab active:cursor-grabbing select-none"
```

Update the drag handle and text:
```tsx
<span className="text-text-muted/40 text-xs select-none">⠿</span>
<span className="text-sm text-text flex-1">
  {line.content || (
    <span className="text-text-muted/40 italic">empty line</span>
  )}
</span>
```

**Step 3: Run tests**

Run: `cd client && bun run test -- --run`
Expected: PASS

**Step 4: Commit**

```bash
git add client/src/components/editor/ReorderMode.tsx client/src/components/editor/SortableStanza.tsx client/src/components/editor/SortableLine.tsx
git commit -m "feat: polish reorder mode with theme tokens"
```

---

### Task 19: Add Loading Skeleton to EditorPage

**Files:**
- Modify: `client/src/pages/EditorPage.tsx`

**Step 1: Update EditorPage loading state**

Replace the loading state (lines 31-38):

Change:
```tsx
  if (!document) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-[var(--color-text-muted)] text-sm">
          Loading&hellip;
        </p>
      </div>
    );
  }
```

To:
```tsx
  if (!document) {
    return (
      <div className="min-h-screen">
        <div className="border-b border-border bg-surface px-6 py-3 flex items-center justify-between">
          <Skeleton variant="text" width="120px" />
          <Skeleton variant="text" width="200px" />
          <Skeleton variant="text" width="80px" />
        </div>
        <div className="max-w-3xl mx-auto px-6 py-8 space-y-6">
          <Skeleton variant="text" width="60%" />
          <Skeleton variant="text" width="80%" />
          <Skeleton variant="text" width="40%" />
          <Skeleton variant="text" width="70%" />
        </div>
      </div>
    );
  }
```

Add import: `import {Skeleton} from '../components/ui';`

**Step 2: Run tests**

Run: `cd client && bun run test -- --run src/pages/EditorPage.test.tsx`
Expected: PASS (or update test if it checks for "Loading" text)

**Step 3: Commit**

```bash
git add client/src/pages/EditorPage.tsx
git commit -m "feat: add skeleton loading state to editor page"
```

---

### Task 20: Final Verification and Lint

**Files:** None new — validation pass

**Step 1: Run full test suite**

Run: `cd client && bun run test -- --run`
Expected: All tests PASS

**Step 2: Run linter**

Run: `cd client && bun run lint`
Expected: No errors. Fix any that appear.

**Step 3: Visual verification**

Run: `cd client && bun run dev`

Check each screen in both light and dark modes:
- [ ] Login page
- [ ] Signup page
- [ ] Document dashboard (empty + with documents)
- [ ] Editor — Write mode
- [ ] Editor — Analyze mode
- [ ] Editor — Reorder mode
- [ ] Theme toggle works in dashboard header
- [ ] Theme toggle works in editor ModeBar
- [ ] Theme persists across page reload

**Step 4: Run Dagger CI check**

Run: `just check`
Expected: All checks PASS

**Step 5: Final commit if any fixes needed**

```bash
git add -u client/src/
git commit -m "fix: address lint and visual issues from UI overhaul"
```

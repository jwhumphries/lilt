import type {ReactNode} from 'react';

const POETRY_LINES = [
  'I sing the body electric',
  'Hope is the thing with feathers',
  'I wandered lonely as a cloud',
  'Shall I compare thee to a summer\u2019s day?',
  'The woods are lovely, dark and deep',
];

interface Props {
  children: ReactNode;
}

export default function AuthLayout({children}: Props) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      {/* Background gradients — rgba values must stay in sync with --color-primary / --color-accent */}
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
          <p
            key={line}
            className="font-display whitespace-nowrap text-6xl italic"
          >
            {line}
          </p>
        ))}
      </div>

      <div className="relative z-10 flex w-full max-w-[440px] flex-col items-center">
        {/* Wordmark */}
        <h1
          className="font-display mb-1 text-6xl font-black italic tracking-tighter"
          style={{
            background:
              'linear-gradient(135deg, var(--color-primary), var(--color-primary-gradient-end))',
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
          {children}
        </div>
      </div>
    </div>
  );
}

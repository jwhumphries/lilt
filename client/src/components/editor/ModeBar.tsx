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
    <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to="/documents"
          className="shrink-0 rounded-full p-1.5 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
          aria-label="Back to documents"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </Link>
        <span className="truncate font-display text-sm font-medium text-text">
          {document?.title ?? ''}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 rounded-lg bg-bg p-1">
        {MODES.map(({value, label}) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`rounded-md px-3 py-1 text-sm transition-colors ${
              mode === value
                ? 'bg-primary font-medium text-white shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span className="w-20 text-right">
          {saveStatus === 'saving' && (
            <span className="animate-pulse text-xs text-text-muted">
              Saving&hellip;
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

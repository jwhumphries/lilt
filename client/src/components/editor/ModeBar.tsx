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
          className="shrink-0 font-display text-lg font-bold italic tracking-tight text-primary transition-colors hover:text-primary-hover"
        >
          Lilt
        </Link>
        <span className="text-border">|</span>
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

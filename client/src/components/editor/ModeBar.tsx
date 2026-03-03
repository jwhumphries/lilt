import {Link} from 'react-router-dom';
import {useEditorStore} from '../../store/editorStore';
import type {Mode} from '../../store/editorStore';

const MODES: Array<{value: Mode; label: string}> = [
  {value: 'write', label: 'Write'},
  {value: 'reorder', label: 'Reorder'},
  {value: 'analyze', label: 'Analyze'},
];

export default function ModeBar() {
  const {document, mode, saveStatus, setMode} = useEditorStore();

  return (
    <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-3">
      <div className="flex min-w-0 items-center gap-4">
        <Link
          to="/documents"
          className="shrink-0 text-sm text-text-muted hover:text-text"
        >
          &larr; Documents
        </Link>
        <span className="truncate text-sm font-medium text-text">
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
                ? 'bg-surface font-medium text-primary shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="w-20 shrink-0 text-right">
        {saveStatus === 'saving' && (
          <span className="text-xs text-text-muted">Saving&hellip;</span>
        )}
        {saveStatus === 'saved' && (
          <span className="text-xs text-accent">Saved</span>
        )}
        {saveStatus === 'error' && (
          <span className="text-xs text-danger">Save failed</span>
        )}
      </div>
    </header>
  );
}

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
    <header className="bg-[var(--color-surface)] border-b border-[var(--color-border)] px-6 py-3 flex items-center justify-between">
      <div className="flex items-center gap-4 min-w-0">
        <Link
          to="/documents"
          className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)] shrink-0"
        >
          &larr; Documents
        </Link>
        <span className="text-sm font-medium text-[var(--color-text)] truncate">
          {document?.title ?? ''}
        </span>
      </div>

      <div className="flex items-center gap-1 bg-[var(--color-bg)] rounded-lg p-1 shrink-0">
        {MODES.map(({value, label}) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`text-sm px-3 py-1 rounded-md transition-colors ${
              mode === value
                ? 'bg-[var(--color-surface)] text-[var(--color-primary)] shadow-sm font-medium'
                : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="w-20 text-right shrink-0">
        {saveStatus === 'saving' && (
          <span className="text-xs text-[var(--color-text-muted)]">
            Saving&hellip;
          </span>
        )}
        {saveStatus === 'saved' && (
          <span className="text-xs text-[var(--color-accent)]">Saved</span>
        )}
        {saveStatus === 'error' && (
          <span className="text-xs text-[var(--color-danger)]">
            Save failed
          </span>
        )}
      </div>
    </header>
  );
}

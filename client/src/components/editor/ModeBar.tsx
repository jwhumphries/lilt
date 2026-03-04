import {useState, useRef} from 'react';
import {Link} from 'react-router-dom';
import {useEditorStore} from '../../store/editorStore';
import type {Mode} from '../../store/editorStore';
import {updateDocument} from '../../api/documents';
import {ThemeSwitcher} from '../ui/ThemeSwitcher';

const MODES: Array<{value: Mode; label: string}> = [
  {value: 'write', label: 'Write'},
  {value: 'reorder', label: 'Reorder'},
  {value: 'analyze', label: 'Analyze'},
];

export default function ModeBar() {
  const {document, mode, saveStatus, setMode, setTitle, setSaveStatus} =
    useEditorStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const startEditing = () => {
    setDraft(document?.title ?? '');
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const saveTitle = async () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (!document || !trimmed || trimmed === document.title) return;
    setTitle(trimmed);
    setSaveStatus('saving');
    try {
      await updateDocument(document.id, {title: trimmed});
      setSaveStatus('saved');
    } catch {
      setTitle(document.title);
      setSaveStatus('error');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      inputRef.current?.blur();
    } else if (e.key === 'Escape') {
      setEditing(false);
    }
  };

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
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={() => void saveTitle()}
            onKeyDown={handleKeyDown}
            className="min-w-0 flex-1 border-b border-primary bg-transparent font-display text-sm font-medium text-text outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={startEditing}
            className="min-w-0 truncate border-b border-transparent font-display text-sm font-medium text-text transition-colors hover:border-text-muted"
            title="Click to edit title"
          >
            {document?.title ?? ''}
          </button>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1 rounded-lg bg-bg p-1">
        {MODES.map(({value, label}) => (
          <button
            key={value}
            type="button"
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

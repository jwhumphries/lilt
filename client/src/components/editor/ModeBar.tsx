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
    <header className="bg-white border-b px-6 py-3 flex items-center justify-between">
      <div className="flex items-center gap-4 min-w-0">
        <Link
          to="/documents"
          className="text-sm text-gray-400 hover:text-gray-600 shrink-0"
        >
          ← Documents
        </Link>
        <span className="text-sm font-medium text-gray-800 truncate">
          {document?.title ?? ''}
        </span>
      </div>

      <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 shrink-0">
        {MODES.map(({value, label}) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`text-sm px-3 py-1 rounded-md transition-colors ${
              mode === value
                ? 'bg-white text-gray-900 shadow-sm font-medium'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="w-20 text-right shrink-0">
        {saveStatus === 'saving' && (
          <span className="text-xs text-gray-400">Saving…</span>
        )}
        {saveStatus === 'saved' && (
          <span className="text-xs text-green-500">Saved</span>
        )}
        {saveStatus === 'error' && (
          <span className="text-xs text-red-500">Save failed</span>
        )}
      </div>
    </header>
  );
}

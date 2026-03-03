import {useAnalyzeStore} from '../../store/analyzeStore';
import type {Overlays} from '../../store/analyzeStore';

const OVERLAY_LABELS: Array<{key: keyof Overlays; label: string}> = [
  {key: 'syllablesPerWord', label: 'Syllables per word'},
  {key: 'syllablesPerLine', label: 'Syllables per line'},
  {key: 'wordsPerLine', label: 'Words per line'},
  {key: 'rhymeScheme', label: 'Rhyme scheme'},
  {key: 'alliteration', label: 'Alliteration'},
];

export default function OverlayPanel() {
  const {overlays, toggleOverlay} = useAnalyzeStore();

  return (
    <div className="flex flex-wrap gap-2 mb-6">
      {OVERLAY_LABELS.map(({key, label}) => (
        <button
          key={key}
          onClick={() => toggleOverlay(key)}
          className={`text-xs px-3 py-1 rounded-full border transition-colors ${
            overlays[key]
              ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
              : 'bg-[var(--color-surface)] text-[var(--color-text-muted)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

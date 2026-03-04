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
    <div className="mb-6 flex flex-wrap gap-2">
      {OVERLAY_LABELS.map(({key, label}) => (
        <button
          key={key}
          type="button"
          aria-pressed={!!overlays[key]}
          onClick={() => toggleOverlay(key)}
          className={`rounded-full border px-3 py-1 text-xs transition-colors ${
            overlays[key]
              ? 'border-primary bg-primary text-white'
              : 'border-border bg-surface text-text-muted hover:border-primary'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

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
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white text-gray-500 border-gray-300 hover:border-indigo-400'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

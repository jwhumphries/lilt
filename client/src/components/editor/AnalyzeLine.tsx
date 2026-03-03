import type {DocumentFull} from '../../api/documents';
import {useAnalyzeStore} from '../../store/analyzeStore';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
}

function getFirstPhoneme(phonemes: string | null): string | null {
  if (!phonemes) return null;
  const first = phonemes.split(' ')[0];
  return first.replace(/[012]$/, '');
}

export default function AnalyzeLine({line}: Props) {
  const {phonetics, rhymeScheme, rhymeColors, overlays} = useAnalyzeStore();

  const words = line.content.split(/\s+/).filter(Boolean);
  const lineWordCount = words.length;
  const lineSyllables = words.reduce((sum, w) => {
    return sum + (phonetics[w.toLowerCase()]?.syllable_count ?? 0);
  }, 0);

  const firstPhonemes = words.map(w =>
    getFirstPhoneme(phonetics[w.toLowerCase()]?.phonemes ?? null),
  );

  const rhymeLetter = rhymeScheme[line.id];
  const rhymeColor = rhymeLetter ? rhymeColors[rhymeLetter] : undefined;

  const showGutter = overlays.syllablesPerLine || overlays.wordsPerLine;

  if (words.length === 0) {
    return <div className="h-5" />;
  }

  return (
    <div className="flex items-start gap-3 py-0.5">
      {showGutter && (
        <div className="w-14 shrink-0 text-right text-xs text-[var(--color-text-muted)] leading-6 tabular-nums">
          {overlays.syllablesPerLine && <span>{lineSyllables}s</span>}
          {overlays.syllablesPerLine && overlays.wordsPerLine && (
            <span className="mx-0.5">·</span>
          )}
          {overlays.wordsPerLine && <span>{lineWordCount}w</span>}
        </div>
      )}

      <div className="flex flex-wrap gap-x-1.5 gap-y-3 flex-1 leading-6">
        {words.map((word, i) => {
          const lw = word.toLowerCase();
          const sylCount = phonetics[lw]?.syllable_count ?? null;
          const fp = firstPhonemes[i];
          const isAllit =
            overlays.alliteration &&
            fp !== null &&
            firstPhonemes.some((p, j) => j !== i && p === fp);

          return (
            <span
              key={`${word}-${i}`}
              className="inline-flex flex-col items-center"
            >
              <span
                className={
                  isAllit
                    ? 'bg-yellow-100 rounded px-0.5 text-[var(--color-text)]'
                    : 'text-[var(--color-text)]'
                }
              >
                {word}
              </span>
              {overlays.syllablesPerWord && sylCount !== null && (
                <span className="text-xs text-[var(--color-primary)]/60 leading-none mt-0.5">
                  {sylCount}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {overlays.rhymeScheme && rhymeLetter && rhymeLetter !== '-' && (
        <span
          className="text-xs font-semibold px-1.5 py-0.5 rounded shrink-0 mt-0.5"
          style={{backgroundColor: rhymeColor, color: 'white'}}
        >
          {rhymeLetter}
        </span>
      )}
    </div>
  );
}

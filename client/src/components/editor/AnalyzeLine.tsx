import type {DocumentFull} from '../../api/documents';
import {useAnalyzeStore} from '../../store/analyzeStore';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
}

function stripPunctuation(word: string): string {
  return word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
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
    return sum + (phonetics[stripPunctuation(w)]?.syllable_count ?? 0);
  }, 0);

  const firstPhonemes = words.map(w =>
    getFirstPhoneme(phonetics[stripPunctuation(w)]?.phonemes ?? null),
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
        <div className="w-16 shrink-0 text-right text-xs leading-relaxed tabular-nums text-text-muted">
          {overlays.syllablesPerLine && <span>{lineSyllables}s</span>}
          {overlays.syllablesPerLine && overlays.wordsPerLine && (
            <span className="mx-0.5">·</span>
          )}
          {overlays.wordsPerLine && <span>{lineWordCount}w</span>}
        </div>
      )}

      <div className="flex flex-1 flex-wrap gap-x-1.5 gap-y-3 font-body text-lg leading-relaxed">
        {words.map((word, i) => {
          const clean = stripPunctuation(word);
          const sylCount = phonetics[clean]?.syllable_count ?? null;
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
                    ? 'rounded bg-highlight px-0.5 text-text'
                    : 'text-text'
                }
              >
                {word}
              </span>
              {overlays.syllablesPerWord && sylCount !== null && (
                <span className="mt-0.5 text-xs leading-none text-primary/60">
                  {sylCount}
                </span>
              )}
            </span>
          );
        })}
      </div>

      {overlays.rhymeScheme && rhymeLetter && rhymeLetter !== '-' && (
        <span
          className="mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold"
          style={{backgroundColor: rhymeColor, color: 'white'}}
        >
          {rhymeLetter}
        </span>
      )}
    </div>
  );
}

import type {DocumentFull} from '../../api/documents';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {
  stripPunctuation,
  getFirstConsonantSound,
  STOP_WORDS,
} from '../../utils/analysis';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
}

export default function AnalyzeLine({line}: Props) {
  const {phonetics, rhymeScheme, rhymeColors, overlays} = useAnalyzeStore();

  const words = line.content.split(/\s+/).filter(Boolean);
  const lineWordCount = words.length;
  const lineSyllables = words.reduce((sum, w) => {
    return sum + (phonetics[stripPunctuation(w)]?.syllable_count ?? 0);
  }, 0);

  const allitSounds = words.map(w => {
    const clean = stripPunctuation(w);
    if (STOP_WORDS.has(clean)) return null;
    return getFirstConsonantSound(phonetics[clean]?.phonemes ?? null);
  });

  const rhymeLetter = rhymeScheme[line.id];
  const rhymeColor = rhymeLetter ? rhymeColors[rhymeLetter] : undefined;

  if (words.length === 0) {
    return <div className="h-5" />;
  }

  return (
    <div className="flex items-start gap-3 py-0.5">
      {overlays.wordsPerLine && (
        <div className="w-10 shrink-0 text-right text-xs leading-relaxed tabular-nums text-text-muted">
          {lineWordCount}w
        </div>
      )}

      <div className="flex flex-1 flex-wrap items-end gap-x-1.5 gap-y-3 font-body text-lg leading-relaxed">
        {words.map((word, i) => {
          const clean = stripPunctuation(word);
          const sylCount = phonetics[clean]?.syllable_count ?? null;
          const sound = allitSounds[i];
          const isAllit =
            overlays.alliteration &&
            sound !== null &&
            allitSounds.some((s, j) => j !== i && s === sound);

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
        {overlays.syllablesPerLine && (
          <span className="self-end text-xs leading-none tabular-nums text-primary/60">
            /{lineSyllables}
          </span>
        )}
        {overlays.rhymeScheme && rhymeLetter && rhymeLetter !== '-' && (
          <span
            className="rounded px-1.5 py-0.5 text-xs font-semibold"
            style={{backgroundColor: rhymeColor, color: 'white'}}
          >
            {rhymeLetter}
          </span>
        )}
      </div>
    </div>
  );
}

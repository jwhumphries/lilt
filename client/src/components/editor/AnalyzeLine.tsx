import type {DocumentFull} from '../../api/documents';
import {useAnalyzeStore} from '../../store/analyzeStore';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
}

function stripPunctuation(word: string): string {
  return word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'in', 'on', 'at', 'to',
  'for', 'is', 'it', 'by', 'as', 'if', 'so', 'no', 'not', 'nor', 'be',
  'am', 'are', 'was', 'were', 'do', 'did', 'has', 'had', 'my', 'his',
  'her', 'its', 'our', 'your', 'we', 'he', 'she', 'me', 'him', 'us',
  'i',
]);

const VOWEL_PHONEMES = new Set([
  'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY',
  'OW', 'OY', 'UH', 'UW',
]);

function getFirstConsonantSound(phonemes: string | null): string | null {
  if (!phonemes) return null;
  const first = phonemes.split(' ')[0].replace(/[012]$/, '');
  if (VOWEL_PHONEMES.has(first)) return null;
  return first;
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

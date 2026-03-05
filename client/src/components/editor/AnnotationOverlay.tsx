import {useRef, useEffect} from 'react';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {stripPunctuation, findAlliterations} from '../../utils/analysis';
import type {WordPosition} from '../../hooks/useWordPositions';

interface Props {
  lineId: number;
  content: string;
  wordPositions: WordPosition[];
}

export default function AnnotationOverlay({
  lineId,
  content,
  wordPositions,
}: Props) {
  const {phonetics, rhymeScheme, rhymeColors, overlays} = useAnalyzeStore();
  const prevWordsRef = useRef<string[]>([]);

  const words = content.split(/\s+/).filter(Boolean);
  const alliterations = overlays.alliteration
    ? findAlliterations(words, phonetics)
    : [];

  const lineSyllables =
    overlays.syllablesPerLine || overlays.syllablesPerWord
      ? words.reduce((sum, w) => {
          return sum + (phonetics[stripPunctuation(w)]?.syllable_count ?? 0);
        }, 0)
      : 0;

  const rhymeLetter = rhymeScheme[lineId];
  const rhymeColor = rhymeLetter ? rhymeColors[rhymeLetter] : undefined;

  // Track which words are new for entrance animations
  const prevWords = prevWordsRef.current;
  const isNewWord = words.map((w, i) => !prevWords[i] || prevWords[i] !== w);
  useEffect(() => {
    prevWordsRef.current = [...words];
  });

  const hasAnyOverlay =
    overlays.syllablesPerWord ||
    overlays.syllablesPerLine ||
    overlays.wordsPerLine ||
    overlays.rhymeScheme ||
    overlays.alliteration;

  if (!hasAnyOverlay || words.length === 0) return null;

  return (
    <>
      {/* Word count — left margin */}
      {overlays.wordsPerLine && (
        <div
          data-annotation
          className="absolute left-0 top-0 w-10 -translate-x-full pr-2 text-right text-xs leading-relaxed tabular-nums text-text-muted"
        >
          {words.length}w
        </div>
      )}

      {/* Per-word annotations */}
      {wordPositions.map((pos, i) => {
        const clean = stripPunctuation(pos.word);
        const sylCount = phonetics[clean]?.syllable_count ?? null;
        const isAllit = overlays.alliteration && alliterations[i];
        const animClass = isNewWord[i]
          ? 'animate__animated animate__fadeInUp animate__faster'
          : '';

        return (
          <span key={`${pos.word}-${i}`}>
            {/* Alliteration highlight */}
            {isAllit && (
              <span
                data-annotation
                className="absolute rounded bg-highlight animate__animated animate__fadeIn animate__faster"
                style={{
                  left: pos.left,
                  top: pos.top,
                  width: pos.width,
                  height: pos.height,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* Syllable count subscript */}
            {overlays.syllablesPerWord && sylCount !== null && (
              <span
                data-annotation
                className={`absolute text-xs leading-none text-primary/60 ${animClass}`}
                style={{
                  left: pos.left + pos.width / 2,
                  top: pos.top + pos.height + 2,
                  transform: 'translateX(-50%)',
                  pointerEvents: 'none',
                }}
              >
                {sylCount}
              </span>
            )}
          </span>
        );
      })}

      {/* Syllable total — after last word */}
      {overlays.syllablesPerLine && wordPositions.length > 0 && (
        <span
          data-annotation
          className="absolute text-xs leading-none tabular-nums text-primary/60"
          style={{
            left:
              wordPositions[wordPositions.length - 1].left +
              wordPositions[wordPositions.length - 1].width +
              8,
            top:
              wordPositions[wordPositions.length - 1].top +
              wordPositions[wordPositions.length - 1].height +
              2,
            pointerEvents: 'none',
          }}
        >
          /{lineSyllables}
        </span>
      )}

      {/* Rhyme badge — right side */}
      {overlays.rhymeScheme && rhymeLetter && rhymeLetter !== '-' && (
        <span
          data-annotation
          className="absolute right-0 top-0 rounded px-1.5 py-0.5 text-xs font-semibold animate__animated animate__fadeIn animate__faster"
          style={{
            backgroundColor: rhymeColor,
            color: 'white',
            pointerEvents: 'none',
          }}
        >
          {rhymeLetter}
        </span>
      )}
    </>
  );
}

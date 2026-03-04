import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {analyzeWords} from '../../api/analyze';
import type {WordPhonetics} from '../../api/analyze';
import type {DocumentFull} from '../../api/documents';
import OverlayPanel from './OverlayPanel';
import AnalyzeLine from './AnalyzeLine';

const RHYME_COLORS = [
  'var(--color-rhyme-a)',
  'var(--color-rhyme-b)',
  'var(--color-rhyme-c)',
  'var(--color-rhyme-d)',
  'var(--color-rhyme-e)',
  'var(--color-rhyme-f)',
  'var(--color-rhyme-g)',
];

function stripPunctuation(word: string): string {
  return word.replace(/[^a-zA-Z'-]/g, '').toLowerCase();
}

function getRhymeKey(phonemes: string): string {
  const parts = phonemes.split(' ');
  let lastStressIdx = -1;
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/[12]$/.test(parts[i])) {
      lastStressIdx = i;
      break;
    }
  }
  return lastStressIdx === -1 ? phonemes : parts.slice(lastStressIdx).join(' ');
}

function computeRhymeScheme(
  stanzas: DocumentFull['stanzas'],
  phonetics: Record<string, WordPhonetics>,
): {scheme: Record<number, string>; colors: Record<string, string>} {
  const lineEndings: Array<{lineId: number; word: string}> = [];
  for (const stanza of stanzas ?? []) {
    for (const line of stanza.lines) {
      const words = line.content.split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        lineEndings.push({
          lineId: line.id,
          word: stripPunctuation(words[words.length - 1]),
        });
      }
    }
  }

  const groups = new Map<string, number[]>();
  for (const {lineId, word} of lineEndings) {
    if (!word) continue;
    const ph = phonetics[word]?.phonemes;
    const key = ph ? getRhymeKey(ph) : `__${word}`;
    const group = groups.get(key) ?? [];
    group.push(lineId);
    groups.set(key, group);
  }

  const scheme: Record<number, string> = {};
  const colors: Record<string, string> = {};
  let idx = 0;
  for (const lineIds of groups.values()) {
    if (lineIds.length >= 2) {
      const letter = String.fromCharCode(65 + idx);
      colors[letter] = RHYME_COLORS[idx % RHYME_COLORS.length];
      for (const id of lineIds) scheme[id] = letter;
      idx++;
    } else {
      scheme[lineIds[0]] = '-';
    }
  }

  return {scheme, colors};
}

export default function AnalyzeMode() {
  const doc = useEditorStore(s => s.document);
  const {setPhonetics, setRhymeScheme, setLoading, loading} = useAnalyzeStore();

  useEffect(() => {
    if (!doc) return;

    const unique = new Set<string>();
    for (const stanza of doc.stanzas) {
      for (const line of stanza.lines) {
        for (const raw of line.content.split(/\s+/).filter(Boolean)) {
          const clean = stripPunctuation(raw);
          if (clean) unique.add(clean);
        }
      }
    }

    if (unique.size === 0) return;

    let cancelled = false;
    setLoading(true);
    void analyzeWords([...unique])
      .then(({words}) => {
        if (cancelled) return;
        setPhonetics(words);
        const {scheme, colors} = computeRhymeScheme(doc.stanzas, words);
        setRhymeScheme(scheme, colors);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      setLoading(false);
    };
  }, [doc, setPhonetics, setRhymeScheme, setLoading]);

  if (!doc) return null;

  return (
    <div>
      <OverlayPanel />
      {loading && <p className="mb-4 text-sm text-text-muted">Analyzing…</p>}
      <div className="space-y-10">
        {doc.stanzas.map(stanza => (
          <div key={stanza.id}>
            {stanza.title && (
              <p className="mb-3 text-xs font-medium uppercase tracking-wide text-text-muted">
                {stanza.title}
              </p>
            )}
            <div>
              {stanza.lines.map(line => (
                <AnalyzeLine key={line.id} line={line} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

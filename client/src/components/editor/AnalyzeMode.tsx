import {useEffect} from 'react';
import {useEditorStore} from '../../store/editorStore';
import {useAnalyzeStore} from '../../store/analyzeStore';
import {analyzeWords} from '../../api/analyze';
import {stripPunctuation, computeRhymeScheme} from '../../utils/analysis';
import OverlayPanel from './OverlayPanel';
import AnalyzeLine from './AnalyzeLine';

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

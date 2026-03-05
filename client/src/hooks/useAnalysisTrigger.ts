import {useCallback, useRef} from 'react';
import {useAnalyzeStore} from '../store/analyzeStore';
import {useEditorStore} from '../store/editorStore';
import {analyzeWords} from '../api/analyze';
import type {WordPhonetics} from '../api/analyze';
import {stripPunctuation, computeRhymeScheme} from '../utils/analysis';

export function findUncachedWords(
  words: string[],
  cached: Record<string, WordPhonetics>,
): string[] {
  const seen = new Set<string>();
  const uncached: string[] = [];
  for (const w of words) {
    const clean = stripPunctuation(w);
    if (!clean || seen.has(clean) || cached[clean]) continue;
    seen.add(clean);
    uncached.push(clean);
  }
  return uncached;
}

export function useAnalysisTrigger() {
  const pendingRef = useRef(false);

  const triggerAnalysis = useCallback(async (content: string) => {
    if (pendingRef.current) return;

    const words = content.split(/\s+/).filter(Boolean);
    const {phonetics, mergePhonetics, setRhymeScheme} =
      useAnalyzeStore.getState();
    const uncached = findUncachedWords(words, phonetics);

    if (uncached.length > 0) {
      pendingRef.current = true;
      try {
        const {words: newPhonetics} = await analyzeWords(uncached);
        mergePhonetics(newPhonetics);
      } catch {
        // API failure — skip update, cached data remains valid
        return;
      } finally {
        pendingRef.current = false;
      }
    }

    // Recompute rhyme scheme from latest state
    const doc = useEditorStore.getState().document;
    const latestPhonetics = useAnalyzeStore.getState().phonetics;
    if (doc) {
      const {scheme, colors} = computeRhymeScheme(doc.stanzas, latestPhonetics);
      setRhymeScheme(scheme, colors);
    }
  }, []);

  const analyzeAllWords = useCallback(async () => {
    const doc = useEditorStore.getState().document;
    if (!doc) return;

    const {phonetics, setPhonetics, setRhymeScheme, setLoading} =
      useAnalyzeStore.getState();
    const allWords: string[] = [];
    for (const stanza of doc.stanzas) {
      for (const line of stanza.lines) {
        for (const raw of line.content.split(/\s+/).filter(Boolean)) {
          allWords.push(raw);
        }
      }
    }

    const uncached = findUncachedWords(allWords, phonetics);
    if (uncached.length === 0) {
      const {scheme, colors} = computeRhymeScheme(doc.stanzas, phonetics);
      setRhymeScheme(scheme, colors);
      return;
    }

    setLoading(true);
    try {
      const {words: newPhonetics} = await analyzeWords(uncached);
      const currentDoc = useEditorStore.getState().document;
      if (currentDoc?.id !== doc.id) return;
      const current = useAnalyzeStore.getState().phonetics;
      const merged = {...current, ...newPhonetics};
      setPhonetics(merged);
      const {scheme, colors} = computeRhymeScheme(currentDoc.stanzas, merged);
      setRhymeScheme(scheme, colors);
    } catch {
      // API failure — skip update
    } finally {
      setLoading(false);
    }
  }, []);

  return {triggerAnalysis, analyzeAllWords};
}

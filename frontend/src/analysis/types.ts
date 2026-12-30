export type Source = 'dict' | 'derived' | 'guess' | 'unknown';

export interface Pronunciation {
  source: Source;
  phones: string[][];
  syllables: number | null;
}

/**
 * Pronunciations by normalised word. A lexicon may gain words but must never
 * change an answer it has given: analyze() caches finished lines against it.
 */
export interface Lexicon {
  get(word: string): Pronunciation | undefined;
}

export interface Beat {
  strong: boolean;
  flagged: boolean;
}

export interface WordAnalysis {
  from: number;
  to: number;
  text: string;
  syllables: number | null;
  source: Source;
  alliterates: boolean;
  beats: Beat[];
}

export interface LineAnalysis {
  kind: 'blank' | 'heading' | 'lyric';
  words: WordAnalysis[];
  /** 0 without `approximate` means nothing to show: draw no counts. */
  syllables: number;
  approximate: boolean;
  /** `color` is 1 to 6, matching the rhyme colours in SPEC.md section 7. */
  rhyme: {letter: string; color: number} | null;
}

import {create} from 'zustand';
import type {WordPhonetics} from '../api/analyze';

export interface Overlays {
  syllablesPerWord: boolean;
  syllablesPerLine: boolean;
  wordsPerLine: boolean;
  rhymeScheme: boolean;
  alliteration: boolean;
}

interface AnalyzeState {
  phonetics: Record<string, WordPhonetics>;
  rhymeScheme: Record<number, string>;
  rhymeColors: Record<string, string>;
  overlays: Overlays;
  loading: boolean;
  setPhonetics: (p: Record<string, WordPhonetics>) => void;
  mergePhonetics: (p: Record<string, WordPhonetics>) => void;
  setRhymeScheme: (
    scheme: Record<number, string>,
    colors: Record<string, string>,
  ) => void;
  toggleOverlay: (key: keyof Overlays) => void;
  setLoading: (l: boolean) => void;
}

export const useAnalyzeStore = create<AnalyzeState>(set => ({
  phonetics: {},
  rhymeScheme: {},
  rhymeColors: {},
  overlays: {
    syllablesPerWord: false,
    syllablesPerLine: false,
    wordsPerLine: false,
    rhymeScheme: true,
    alliteration: true,
  },
  loading: false,

  setPhonetics: phonetics => set({phonetics}),
  mergePhonetics: incoming =>
    set(state => ({phonetics: {...state.phonetics, ...incoming}})),
  setRhymeScheme: (rhymeScheme, rhymeColors) => set({rhymeScheme, rhymeColors}),
  toggleOverlay: key =>
    set(state => ({
      overlays: {...state.overlays, [key]: !state.overlays[key]},
    })),
  setLoading: loading => set({loading}),
}));

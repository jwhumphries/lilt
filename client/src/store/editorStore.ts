import {create} from 'zustand';
import type {DocumentFull} from '../api/documents';

type Stanza = DocumentFull['stanzas'][0];
type Line = Stanza['lines'][0];

export type Mode = 'write' | 'reorder' | 'analyze';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface EditorState {
  document: DocumentFull | null;
  mode: Mode;
  saveStatus: SaveStatus;
  setDocument: (doc: DocumentFull) => void;
  setMode: (mode: Mode) => void;
  setSaveStatus: (status: SaveStatus) => void;
  updateLineContent: (
    stanzaId: number,
    lineId: number,
    content: string,
  ) => void;
  addLine: (stanzaId: number, line: Line, afterLineId?: number) => void;
  removeLine: (stanzaId: number, lineId: number) => void;
  addStanza: (stanza: Stanza) => void;
  removeStanza: (stanzaId: number) => void;
}

export const useEditorStore = create<EditorState>(set => ({
  document: null,
  mode: 'write',
  saveStatus: 'idle',

  setDocument: document => set({document}),
  setMode: mode => set({mode}),
  setSaveStatus: saveStatus => set({saveStatus}),

  updateLineContent: (stanzaId, lineId, content) =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: state.document.stanzas.map(s =>
            s.id === stanzaId
              ? {
                  ...s,
                  lines: s.lines.map(l =>
                    l.id === lineId ? {...l, content} : l,
                  ),
                }
              : s,
          ),
        },
      };
    }),

  addLine: (stanzaId, line, afterLineId) =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: state.document.stanzas.map(s => {
            if (s.id !== stanzaId) return s;
            const lines = [...s.lines];
            if (afterLineId !== undefined) {
              const idx = lines.findIndex(l => l.id === afterLineId);
              lines.splice(idx + 1, 0, line);
            } else {
              lines.push(line);
            }
            return {...s, lines};
          }),
        },
      };
    }),

  removeLine: (stanzaId, lineId) =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: state.document.stanzas.map(s =>
            s.id === stanzaId
              ? {...s, lines: s.lines.filter(l => l.id !== lineId)}
              : s,
          ),
        },
      };
    }),

  addStanza: stanza =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: [...state.document.stanzas, stanza],
        },
      };
    }),

  removeStanza: stanzaId =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: state.document.stanzas.filter(s => s.id !== stanzaId),
        },
      };
    }),
}));

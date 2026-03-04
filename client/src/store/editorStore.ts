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
  setDocument: (doc: DocumentFull | null) => void;
  setMode: (mode: Mode) => void;
  setSaveStatus: (status: SaveStatus) => void;
  setTitle: (title: string) => void;
  updateLineContent: (
    stanzaId: number,
    lineId: number,
    content: string,
  ) => void;
  addLine: (stanzaId: number, line: Line, afterLineId?: number) => void;
  removeLine: (stanzaId: number, lineId: number) => void;
  addStanza: (stanza: Stanza) => void;
  removeStanza: (stanzaId: number) => void;
  setStanzaOrder: (stanzaIds: number[]) => void;
  setLineOrder: (stanzaId: number, lineIds: number[]) => void;
  moveLineToStanza: (
    lineId: number,
    fromStanzaId: number,
    toStanzaId: number,
    afterLineId?: number,
  ) => void;
}

export const useEditorStore = create<EditorState>(set => ({
  document: null,
  mode: 'write',
  saveStatus: 'idle',

  setDocument: document => set({document}),
  setMode: mode => set({mode}),
  setSaveStatus: saveStatus => set({saveStatus}),
  setTitle: title =>
    set(state => {
      if (!state.document) return state;
      return {document: {...state.document, title}};
    }),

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
              if (idx === -1) lines.push(line);
              else lines.splice(idx + 1, 0, line);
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

  setStanzaOrder: stanzaIds =>
    set(state => {
      if (!state.document) return state;
      const byId = new Map(state.document.stanzas.map(s => [s.id, s]));
      return {
        document: {
          ...state.document,
          stanzas: stanzaIds.map(id => byId.get(id)!),
        },
      };
    }),

  setLineOrder: (stanzaId, lineIds) =>
    set(state => {
      if (!state.document) return state;
      return {
        document: {
          ...state.document,
          stanzas: state.document.stanzas.map(s => {
            if (s.id !== stanzaId) return s;
            const byId = new Map(s.lines.map(l => [l.id, l]));
            return {...s, lines: lineIds.map(id => byId.get(id)!)};
          }),
        },
      };
    }),

  moveLineToStanza: (lineId, fromStanzaId, toStanzaId, afterLineId) =>
    set(state => {
      if (!state.document) return state;
      let moving: Line | undefined;
      const stanzas = state.document.stanzas.map(s => {
        if (s.id !== fromStanzaId) return s;
        moving = s.lines.find(l => l.id === lineId);
        return {...s, lines: s.lines.filter(l => l.id !== lineId)};
      });
      if (!moving) return state;
      const moved = moving;
      return {
        document: {
          ...state.document,
          stanzas: stanzas.map(s => {
            if (s.id !== toStanzaId) return s;
            const lines = [...s.lines];
            if (afterLineId !== undefined) {
              const idx = lines.findIndex(l => l.id === afterLineId);
              if (idx === -1) lines.push(moved);
              else lines.splice(idx + 1, 0, moved);
            } else {
              lines.push(moved);
            }
            return {...s, lines};
          }),
        },
      };
    }),
}));

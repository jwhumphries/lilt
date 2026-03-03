import {forwardRef, useRef, useEffect, useCallback} from 'react';
import type {DocumentFull} from '../../api/documents';
import {updateLine, deleteLine} from '../../api/editor';
import {useEditorStore} from '../../store/editorStore';
import {useDebounce} from '../../hooks/useDebounce';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
  stanzaId: number;
  documentId: number;
  onEnter: () => void;
  onEnterEmpty?: () => void;
  onDeleteLine: () => void;
}

const LineEditor = forwardRef<HTMLTextAreaElement, Props>(
  ({line, stanzaId, documentId, onEnter, onEnterEmpty, onDeleteLine}, ref) => {
    const {updateLineContent, removeLine, setSaveStatus} = useEditorStore();
    const internalRef = useRef<HTMLTextAreaElement>(null);

    const setRef = useCallback(
      (el: HTMLTextAreaElement | null) => {
        (
          internalRef as React.MutableRefObject<HTMLTextAreaElement | null>
        ).current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref)
          (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current =
            el;
      },
      [ref],
    );

    const autoResize = () => {
      const el = internalRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };

    useEffect(() => {
      autoResize();
    }, [line.content]);

    const saveToApi = useCallback(
      async (content: string) => {
        setSaveStatus('saving');
        try {
          await updateLine(documentId, stanzaId, line.id, {content});
          setSaveStatus('saved');
        } catch {
          setSaveStatus('error');
        }
      },
      [documentId, stanzaId, line.id, setSaveStatus],
    );

    const debouncedSave = useDebounce(saveToApi, 2000);

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      updateLineContent(stanzaId, line.id, e.target.value);
      debouncedSave(e.target.value);
      autoResize();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (line.content.trim() === '' && onEnterEmpty) {
          onEnterEmpty();
        } else {
          onEnter();
        }
      } else if (e.key === 'Backspace' && line.content === '') {
        e.preventDefault();
        onDeleteLine();
        removeLine(stanzaId, line.id);
        void deleteLine(documentId, stanzaId, line.id);
      }
    };

    return (
      <textarea
        ref={setRef}
        data-line-id={line.id}
        value={line.content}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        rows={1}
        className="w-full resize-none bg-transparent text-[var(--color-text)] text-base leading-relaxed focus:outline-none placeholder:text-[var(--color-text-muted)]/50"
        placeholder="…"
      />
    );
  },
);

LineEditor.displayName = 'LineEditor';

export default LineEditor;

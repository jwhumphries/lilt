import {forwardRef, useRef, useEffect, useCallback} from 'react';
import type {DocumentFull} from '../../api/documents';
import {updateLine, deleteLine} from '../../api/editor';
import {useEditorStore} from '../../store/editorStore';
import {useDebounce} from '../../hooks/useDebounce';
import {useWordPositions} from '../../hooks/useWordPositions';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';
import AnnotationOverlay from './AnnotationOverlay';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
  stanzaId: number;
  documentId: number;
  onEnter: () => void;
  onEnterEmpty?: () => void;
  onDeleteLine: () => void;
}

const EditableLine = forwardRef<HTMLDivElement, Props>(
  ({line, stanzaId, documentId, onEnter, onEnterEmpty, onDeleteLine}, ref) => {
    const {updateLineContent, removeLine, addLine, setSaveStatus} =
      useEditorStore();
    const internalRef = useRef<HTMLDivElement>(null);
    const {positions, measure} = useWordPositions();
    const {triggerAnalysis} = useAnalysisTrigger();

    const setRef = useCallback(
      (el: HTMLDivElement | null) => {
        (internalRef as React.MutableRefObject<HTMLDivElement | null>).current =
          el;
        if (typeof ref === 'function') ref(el);
        else if (ref)
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = el;
      },
      [ref],
    );

    // Sync content from store to contentEditable (only when it differs)
    useEffect(() => {
      const el = internalRef.current;
      if (!el) return;
      if (el.textContent !== line.content) {
        el.textContent = line.content;
      }
      measure(el);
    }, [line.content, measure]);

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

    const handleInput = () => {
      const el = internalRef.current;
      if (!el) return;
      const content = el.textContent ?? '';
      updateLineContent(stanzaId, line.id, content);
      debouncedSave(content);
      measure(el);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const content = internalRef.current?.textContent ?? '';
        if (content.trim() === '' && onEnterEmpty) {
          onEnterEmpty();
        } else {
          onEnter();
        }
      } else if (
        e.key === 'Backspace' &&
        (internalRef.current?.textContent ?? '') === ''
      ) {
        e.preventDefault();
        onDeleteLine();
        removeLine(stanzaId, line.id);
        deleteLine(documentId, stanzaId, line.id).catch(() => {
          addLine(stanzaId, line);
          setSaveStatus('error');
        });
      } else if (e.key === ' ' || e.key === 'Tab') {
        // Trigger analysis on whitespace (after the character is inserted)
        setTimeout(() => {
          const content = internalRef.current?.textContent ?? '';
          void triggerAnalysis(content);
        }, 0);
      }
    };

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault();
      const text = e.clipboardData.getData('text/plain');
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
      } else if (internalRef.current) {
        internalRef.current.textContent =
          (internalRef.current.textContent ?? '') + text;
      }
      const content = internalRef.current?.textContent ?? '';
      updateLineContent(stanzaId, line.id, content);
      debouncedSave(content);
      measure(internalRef.current);
      void triggerAnalysis(content);
    };

    return (
      <div className="relative" style={{paddingLeft: 40}}>
        <div
          ref={setRef}
          contentEditable
          role="textbox"
          data-line-id={line.id}
          onInput={handleInput}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          suppressContentEditableWarning
          className="w-full bg-transparent font-body text-lg leading-relaxed text-text focus:outline-none"
          data-placeholder="…"
          style={{minHeight: '1.75rem'}}
        />
        <AnnotationOverlay
          lineId={line.id}
          content={line.content}
          wordPositions={positions}
        />
      </div>
    );
  },
);

EditableLine.displayName = 'EditableLine';

export default EditableLine;

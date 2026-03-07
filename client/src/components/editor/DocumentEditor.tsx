import {useRef, useEffect, useCallback} from 'react';
import {useEditorStore} from '../../store/editorStore';
import {useDebounce} from '../../hooks/useDebounce';
import {useLineGroupedPositions} from '../../hooks/useWordPositions';
import {useAnalysisTrigger} from '../../hooks/useAnalysisTrigger';
import {
  serializeDocument,
  parseText,
  diffDocument,
} from '../../utils/documentText';
import type {DiffOp} from '../../utils/documentText';
import {
  createStanza,
  createLine,
  updateLine,
  deleteLine,
  deleteStanza,
} from '../../api/editor';
import AnnotationOverlay from './AnnotationOverlay';

export default function DocumentEditor() {
  const {document: doc, setSaveStatus} = useEditorStore();
  const editorRef = useRef<HTMLDivElement>(null);
  const {groups, measure} = useLineGroupedPositions();
  const {triggerAnalysis} = useAnalysisTrigger();

  // Serialize document to text and set on mount / external changes
  useEffect(() => {
    const el = editorRef.current;
    if (!el || !doc) return;
    const text = serializeDocument(doc);
    if (el.textContent !== text) {
      el.textContent = text;
    }
    measure(el);
  }, [doc?.id, measure]);

  const applyOps = useCallback(
    async (ops: DiffOp[]) => {
      if (!doc || ops.length === 0) return;
      setSaveStatus('saving');
      try {
        for (const op of ops) {
          switch (op.type) {
            case 'updateLine':
              await updateLine(doc.id, op.stanzaId, op.lineId, {
                content: op.content,
              });
              break;
            case 'createLine':
              await createLine(doc.id, op.stanzaId, {content: op.content});
              break;
            case 'deleteLine':
              await deleteLine(doc.id, op.stanzaId, op.lineId);
              break;
            case 'createStanza': {
              const {stanza} = await createStanza(doc.id);
              for (const content of op.lines) {
                await createLine(doc.id, stanza.id, {content});
              }
              break;
            }
            case 'deleteStanza':
              await deleteStanza(doc.id, op.stanzaId);
              break;
          }
        }
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    },
    [doc, setSaveStatus],
  );

  const syncToApi = useDebounce((text: string) => {
    if (!doc) return;
    const parsed = parseText(text);
    const ops = diffDocument(parsed, doc);
    void applyOps(ops);
  }, 2000);

  const debouncedAnalysis = useDebounce(
    (text: string) => void triggerAnalysis(text),
    500,
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const el = editorRef.current;
      if (!el || !el.firstChild) return;

      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;

      // Calculate cursor offset in the full text
      const range = sel.getRangeAt(0);
      const preRange = document.createRange();
      preRange.selectNodeContents(el);
      preRange.setEnd(range.startContainer, range.startOffset);
      const startOffset = preRange.toString().length;

      // If there's a selection, get end offset too
      preRange.setEnd(range.endContainer, range.endOffset);
      const endOffset = sel.isCollapsed
        ? startOffset
        : preRange.toString().length;

      // Splice \n into text
      const text = el.textContent ?? '';
      const before = text.slice(0, startOffset);
      const after = text.slice(endOffset);
      const newText = before + '\n' + after;
      el.textContent = newText;

      // Place cursor after the \n
      if (el.firstChild) {
        const newRange = document.createRange();
        newRange.setStart(el.firstChild, startOffset + 1);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }

      handleInput();
    }
  };

  const handleInput = () => {
    const el = editorRef.current;
    if (!el || !doc) return;

    // Read current text -- innerText preserves \n for block elements
    const text = el.innerText ?? '';

    // Normalize: if browser inserted <div>/<br> elements, reset to clean text node
    if (
      el.childNodes.length !== 1 ||
      el.firstChild?.nodeType !== Node.TEXT_NODE
    ) {
      const sel = window.getSelection();
      let cursorOffset = 0;
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const preRange = document.createRange();
        preRange.selectNodeContents(el);
        preRange.setEnd(range.startContainer, range.startOffset);
        cursorOffset = preRange.toString().length;
      }
      el.textContent = text;
      if (sel && el.firstChild) {
        const newRange = document.createRange();
        const offset = Math.min(cursorOffset, text.length);
        newRange.setStart(el.firstChild, offset);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
    }

    // Update store with parsed structure
    const parsed = parseText(text);
    const stanzas = doc.stanzas;
    for (let si = 0; si < parsed.length && si < stanzas.length; si++) {
      const stanza = stanzas[si];
      for (
        let li = 0;
        li < parsed[si].length && li < stanza.lines.length;
        li++
      ) {
        const line = stanza.lines[li];
        if (line.content !== parsed[si][li]) {
          useEditorStore
            .getState()
            .updateLineContent(stanza.id, line.id, parsed[si][li]);
        }
      }
    }

    measure(el);
    syncToApi(text);
    debouncedAnalysis(text);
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
    }
    handleInput();
  };

  if (!doc) return null;

  // Build line metadata for annotations
  const allTextLines: Array<{lineId: number | null; content: string}> = [];
  doc.stanzas.forEach((stanza, si) => {
    stanza.lines.forEach(line => {
      allTextLines.push({lineId: line.id, content: line.content});
    });
    if (si < doc.stanzas.length - 1) {
      allTextLines.push({lineId: null, content: ''}); // blank separator
    }
  });

  return (
    <div className="relative" style={{paddingLeft: 40}}>
      <div
        ref={editorRef}
        contentEditable
        role="textbox"
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        suppressContentEditableWarning
        className="bg-transparent font-body text-lg text-text focus:outline-none"
        style={{
          whiteSpace: 'pre-wrap',
          minHeight: '10rem',
          lineHeight: 1.75,
          width: 'max-content',
          minWidth: '100%',
        }}
      />
      {groups.map((group, i) => {
        const lineMeta = allTextLines[i];
        if (!lineMeta || lineMeta.lineId === null) return null;
        return (
          <AnnotationOverlay
            key={lineMeta.lineId}
            lineId={lineMeta.lineId}
            content={lineMeta.content}
            wordPositions={group.words}
          />
        );
      })}
    </div>
  );
}

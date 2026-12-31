import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import {parseStanzas, serializeStanzas} from '../analysis';
import {useEditor, useEditorValue} from '../editor/context';
import {matchesKey} from '../editor/keys';
import {describe} from './describe';
import {
  cleanName,
  documentLine,
  duplicateLine,
  duplicateStanza,
  move,
  moveHeld,
  newStanza,
  pick,
  remove,
  rename,
  spotAt,
  toEdit,
} from './moves';
import type {Arrangement, Spot, TextEdit} from './moves';
import {rhymeAgain, toRows} from './rows';

/**
 * What is held is only a pair of places in `content`, and stops counting when
 * the text changes under it. The document itself changes on the drop.
 */
interface Hold {
  content: string;
  from: Spot;
  to: Spot;
  by: 'keys' | 'pointer';
}

interface Naming {
  content: string;
  stanza: number;
  isNew: boolean;
}

export interface ReorderOptions {
  onLeave: () => void;
  onSendLine: (line: number) => void;
}

const elsewhere =
  'input, textarea, select, button, a, dialog, [contenteditable="true"], [role="menu"]';

/** The selection is the editor's cursor, so undo and other tabs move it too. */
export function useReorder({onLeave, onSendLine}: ReorderOptions) {
  const editor = useEditor();
  const content = useEditorValue(({content}) => content);
  const analysis = useEditorValue(({analysis}) => analysis);
  const cursorLine = useEditorValue(({cursorLine}) => cursorLine);
  const [whole, setWhole] = useState(false);
  const [hold, setHold] = useState<Hold | null>(null);
  const [naming, setNaming] = useState<Naming | null>(null);
  const [message, setMessage] = useState('');
  const leavingRef = useRef(false);
  /** Set when an action here means that focus belongs on the selection. */
  const wantsFocusRef = useRef(true);

  const stanzas = useMemo(() => parseStanzas(content), [content]);
  const rows = useMemo(() => toRows(stanzas, analysis), [stanzas, analysis]);
  const held = hold?.content === content ? hold : null;
  const named = naming?.content === content ? naming : null;
  // Gone for good, even if an undo brings the same text back.
  if (hold !== held) setHold(null);
  if (naming !== named) setNaming(null);
  const groups = useMemo(
    () =>
      held
        ? rhymeAgain(move(rows, held.from, held.to), text =>
            editor.analyze(text),
          )
        : rows,
    [rows, held, editor],
  );
  const cursor = useMemo(
    () => spotAt(stanzas, cursorLine),
    [stanzas, cursorLine],
  );
  const picked = cursor && whole ? {...cursor, line: null} : cursor;
  const selected = held ? held.to : picked;

  // The same function each time, so that 300 lines need not render again.
  const selectAt = useCallback(
    (line: number, isWhole: boolean) => {
      setWhole(isWhole);
      editor.setCursorLine(line);
    },
    [editor],
  );

  function select(spot: Spot) {
    selectAt(documentLine(stanzas, spot), spot.line === null);
  }

  function replace({content, selection}: TextEdit, userEvent: string) {
    return editor.replaceContent(content, {selection, userEvent});
  }

  function apply(next: Arrangement, userEvent: string, said: string) {
    const edit = toEdit(next);
    // Nothing moved: leave the text alone, untidy blank lines included.
    if (edit.content === serializeStanzas(stanzas)) select(next.spot);
    else if (replace(edit, userEvent)) setWhole(next.spot.line === null);
    else return;
    setMessage(said);
  }

  function moveTo(from: Spot, to: Spot, said = '') {
    const next = move(stanzas, from, to);
    const kind = to.line === null ? 'stanza' : 'line';
    apply({stanzas: next, spot: to}, `move.${kind}`, said + describe(next, to));
  }

  function grab(from: Spot, by: Hold['by']) {
    setHold({content, from, to: from, by});
    setMessage(`Holding. ${describe(stanzas, from)}`);
  }

  function holdAt(to: Spot) {
    if (!held || (to.stanza === held.to.stanza && to.line === held.to.line)) {
      return;
    }
    setHold({...held, to});
    setMessage(describe(move(stanzas, held.from, to), to));
  }

  function drop() {
    if (!held) return;
    wantsFocusRef.current = true;
    setHold(null);
    moveTo(held.from, held.to, 'Dropped. ');
  }

  function putBack() {
    setHold(null);
    setMessage('Put back.');
  }

  function step(by: 1 | -1) {
    if (held) holdAt(moveHeld(groups, held.to, by));
    else if (selected) select(pick(groups, selected, by));
  }

  const actions = {
    moveBy: (by: 1 | -1) => {
      if (!selected) return;
      moveTo(selected, moveHeld(stanzas, selected, by));
    },
    send: () => {
      if (typeof selected?.line === 'number') {
        onSendLine(documentLine(stanzas, selected));
      }
    },
    duplicate: () => {
      if (!selected) return;
      const {stanza, line} = selected;
      if (line !== null) {
        apply(duplicateLine(stanzas, stanza, line), 'input', 'Duplicated.');
      } else if (replace(duplicateStanza(content, cursorLine), 'input')) {
        setMessage('Duplicated.');
      }
    },
    remove: () => {
      if (selected) apply(remove(stanzas, selected), 'delete', 'Deleted.');
    },
    rename: () => {
      if (selected) {
        setNaming({content, stanza: selected.stanza, isNew: false});
      }
    },
    addStanza: () => {
      setNaming({content, stanza: selected?.stanza ?? 0, isNew: true});
    },
    undo: () => {
      if (held) putBack();
      else if (editor.undo()) setMessage('Undone.');
    },
    redo: () => {
      if (!held && editor.redo()) setMessage('Redone.');
    },
  };

  function finishNaming(name: string | null) {
    // Another tab may have changed the text since the name was opened.
    if (named?.content !== editor.content) return;
    setNaming(null);
    if (name === null) return;
    if (!named.isNew) {
      apply(rename(stanzas, named.stanza, name), 'input', 'Renamed.');
    } else if (cleanName(name)) {
      const {content, selection} = newStanza(editor.content, cursorLine, name);
      const at = {anchor: selection.anchor - 1};
      if (replace({content, selection: at}, 'input')) {
        setWhole(true);
        setMessage('Added.');
      }
    }
  }

  function leave() {
    // The screen can take a moment to change; no key may act on it by then.
    leavingRef.current = true;
    onLeave();
  }

  const moves: Record<string, () => void> = {
    ArrowUp: () => step(-1),
    k: () => step(-1),
    ArrowDown: () => step(1),
    j: () => step(1),
  };
  const toStanza = () => setWhole(true);
  const toLines = () => {
    if (selected?.line !== null) return;
    if (cursor?.line !== null) setWhole(false);
    else if (stanzas[selected.stanza]!.lines.length > 0) {
      select({...selected, line: 0});
    }
  };
  const grabSelected = () => {
    if (selected) grab(selected, 'keys');
  };
  const holding: Record<string, () => void> = {
    Enter: drop,
    ' ': drop,
    Escape: putBack,
    u: putBack,
  };
  const picking: Record<string, () => void> = {
    ArrowLeft: toStanza,
    h: toStanza,
    ArrowRight: toLines,
    l: toLines,
    Enter: grabSelected,
    ' ': grabSelected,
    Escape: leave,
    s: actions.send,
    d: actions.duplicate,
    x: actions.remove,
    r: actions.rename,
    o: actions.addStanza,
    u: actions.undo,
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (leavingRef.current || event.defaultPrevented || event.isComposing)
      return;
    if (event.target instanceof Element && event.target.closest(elsewhere)) {
      return;
    }
    const isUndo = matchesKey(event, 'Mod-z');
    if (isUndo || matchesKey(event, 'Mod-Shift-z')) {
      event.preventDefault();
      wantsFocusRef.current = true;
      if (isUndo) actions.undo();
      else actions.redo();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }
    // The drag has its own Escape, and nothing else applies during one.
    if (held?.by === 'pointer') return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const run = moves[key] ?? (held ? holding : picking)[key];
    if (!run) return;
    event.preventDefault();
    wantsFocusRef.current = true;
    if (!event.repeat || moves[key]) run();
  });

  useEffect(() => {
    // Capture, so that Escape is read before the drag it cancels is over.
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener, {capture: true});
    return () =>
      window.removeEventListener('keydown', listener, {capture: true});
  }, []);

  return {
    groups,
    selected,
    heldBy: held?.by ?? null,
    naming: named,
    message,
    wantsFocusRef,
    actions,
    selectAt,
    grab,
    holdAt,
    drop,
    putBack,
    finishNaming,
  };
}

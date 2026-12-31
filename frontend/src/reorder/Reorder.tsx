import {useImperativeHandle, useLayoutEffect, useRef} from 'react';
import type {FocusEvent, Ref} from 'react';
import {useEditorValue} from '../editor/context';
import {DragArea} from './DragArea';
import {ItemMenu} from './ItemMenu';
import type {MenuItem} from './ItemMenu';
import type {ItemState} from './itemState';
import {LineBlock} from './LineBlock';
import {LineFace} from './LineFace';
import {NameInput} from './NameInput';
import {StanzaBlock} from './StanzaBlock';
import {StanzaFace} from './StanzaFace';
import {useReorder} from './useReorder';

/** For commands that act on what is selected here. */
export interface ReorderHandle {
  focus: () => void;
  /** Opens the box for its name. */
  addStanza: () => void;
  send: () => void;
}

interface ReorderProps {
  ref?: Ref<ReorderHandle>;
  /** False once the keys belong to another screen. */
  active: boolean;
  onLeave: () => void;
  /** Zero-based document line. The parent does the sending. */
  onSendLine: (line: number) => void;
  /** True while a line or stanza is held, for the bar's name and hint. */
  onHoldingChange?: (holding: boolean) => void;
}

export function Reorder({
  ref,
  active,
  onLeave,
  onSendLine,
  onHoldingChange,
}: ReorderProps) {
  const title = useEditorValue(({title}) => title);
  const reorder = useReorder({active, onLeave, onSendLine});
  const {groups, selected, heldBy, naming, actions, wantsFocusRef} = reorder;
  const pageRef = useRef<HTMLDivElement>(null);
  const holding = heldBy !== null;

  useLayoutEffect(() => {
    onHoldingChange?.(holding);
  }, [holding, onHoldingChange]);

  const stanza = selected?.stanza;
  const line = selected?.line;
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!active || !page || naming || heldBy === 'pointer') return;
    const item =
      page.querySelector<HTMLElement>('[data-selected]') ?? pageRef.current;
    if (!item) return;
    // Focus in the scratchpad stays there when the text changes under us.
    const byKey = wantsFocusRef.current;
    if (byKey || page.contains(document.activeElement)) {
      item.focus({preventScroll: true});
    }
    wantsFocusRef.current = false;
    if (item === page) return;
    if (byKey && stanza === 0 && !line) page.scrollTop = 0;
    if (line === null) item.closest('section')?.scrollIntoView(nearest);
    item.scrollIntoView(nearest);
  }, [active, groups, stanza, line, heldBy, naming, wantsFocusRef]);

  const held = holding && selected ? groups[selected.stanza] : undefined;
  const heldLine =
    typeof selected?.line === 'number' ? held?.lines[selected.line] : undefined;

  function stateOf(stanza: number, line: number | null): ItemState {
    if (selected?.stanza !== stanza || selected.line !== line) return 'idle';
    if (heldBy === 'pointer') return 'dragged';
    return heldBy === 'keys' ? 'held' : 'selected';
  }

  const menuItems: MenuItem[] = [
    {label: 'Move up', run: () => actions.moveBy(-1)},
    {label: 'Move down', run: () => actions.moveBy(1)},
    ...(selected?.line === null
      ? []
      : [{label: 'Send to scratchpad', keyHint: 's', run: actions.send}]),
    {label: 'Duplicate', keyHint: 'd', run: actions.duplicate},
    {label: 'Delete', keyHint: 'x', run: actions.remove},
    {label: 'Rename stanza', keyHint: 'r', run: actions.rename},
    {label: 'New stanza', keyHint: 'o', run: actions.addStanza},
    {label: 'Undo', keyHint: 'u', run: actions.undo},
  ];

  function focusItem() {
    wantsFocusRef.current = true;
    const page = pageRef.current;
    const item = page?.querySelector<HTMLElement>('[data-selected]') ?? page;
    item?.focus({preventScroll: true});
  }

  useImperativeHandle(ref, () => ({
    focus: focusItem,
    addStanza: () => {
      if (holding) reorder.putBack();
      actions.addStanza();
    },
    send: () => {
      if (holding) return;
      wantsFocusRef.current = true;
      actions.send();
    },
  }));

  function onBlur({currentTarget, relatedTarget}: FocusEvent) {
    if (relatedTarget && !currentTarget.contains(relatedTarget)) {
      wantsFocusRef.current = false;
    }
  }

  const menuFor = (stanza: number, line: number | null) =>
    stateOf(stanza, line) === 'selected' && !naming ? (
      <ItemMenu items={menuItems} onClose={focusItem} />
    ) : null;

  function onNamed(name: string | null, refocus: boolean) {
    if (refocus) wantsFocusRef.current = true;
    reorder.finishNaming(name);
  }

  function onDragStart(id: string) {
    for (const [stanza, group] of groups.entries()) {
      const line = group.lines.findIndex(row => row.id === id);
      if (group.id === id) reorder.grab({stanza, line: null}, 'pointer');
      else if (line >= 0) reorder.grab({stanza, line}, 'pointer');
    }
  }

  const newName = naming?.isNew ? (
    <section className="mb-[14px] border-2 border-base-content px-3 py-[10px]">
      <NameInput name="" onDone={onNamed} />
    </section>
  ) : null;

  return (
    <div
      ref={pageRef}
      tabIndex={-1}
      className="page relative outline-none"
      onBlur={onBlur}
      // Pressing anywhere puts down what the keys hold, right where it is.
      onPointerDownCapture={() => {
        if (heldBy === 'keys') reorder.drop();
      }}
    >
      <div className="sheet">
        <h1 className="doc-title px-[26px] wrap-anywhere">
          {title || <span className="text-muted">Untitled</span>}
        </h1>
        <div className="font-body text-[21px] leading-normal narrow:text-[18px]">
          <DragArea
            dragging={
              heldBy === 'pointer' ? (heldLine ? 'line' : 'stanza') : null
            }
            overlay={
              heldLine ? (
                <div className="cursor-grabbing border-2 border-primary bg-primary text-primary-content">
                  <LineFace
                    text={heldLine.text}
                    endFrom={heldLine.endFrom}
                    endTo={heldLine.endTo}
                    letter={heldLine.rhyme?.letter}
                    color={undefined}
                  />
                </div>
              ) : (
                held && <StanzaFace {...held} />
              )
            }
            onStart={onDragStart}
            onMove={reorder.holdAt}
            onDrop={reorder.drop}
            onCancel={reorder.putBack}
          >
            {groups.map((group, stanza) => (
              <div key={group.id}>
                <StanzaBlock
                  id={group.id}
                  heading={group.heading}
                  at={group.at}
                  state={stateOf(stanza, null)}
                  onSelect={reorder.selectAt}
                  nameInput={
                    naming && !naming.isNew && naming.stanza === stanza ? (
                      <NameInput name={group.heading ?? ''} onDone={onNamed} />
                    ) : null
                  }
                  menu={menuFor(stanza, null)}
                >
                  {group.lines.map((row, line) => (
                    <LineBlock
                      key={row.id}
                      id={row.id}
                      at={row.at}
                      state={stateOf(stanza, line)}
                      onSelect={reorder.selectAt}
                      menu={menuFor(stanza, line)}
                      text={row.text}
                      endFrom={row.endFrom}
                      endTo={row.endTo}
                      letter={row.rhyme?.letter}
                      color={row.rhyme?.color}
                    />
                  ))}
                </StanzaBlock>
                {naming?.stanza === stanza && newName}
              </div>
            ))}
          </DragArea>
          {groups.length === 0 &&
            (newName ?? (
              <p className="px-[26px] text-muted">
                Nothing to reorder yet.{' '}
                <button
                  type="button"
                  className="cursor-pointer text-base-content underline"
                  onClick={actions.addStanza}
                >
                  Add a stanza
                </button>
              </p>
            ))}
        </div>
      </div>
      <p aria-live="polite" className="sr-only">
        {reorder.message}
      </p>
    </div>
  );
}

const nearest: ScrollIntoViewOptions = {block: 'nearest'};

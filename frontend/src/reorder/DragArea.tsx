import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type {DragStartEvent} from '@dnd-kit/core';
import {useLayoutEffect, useRef} from 'react';
import type {ReactNode} from 'react';
import {dropSpot} from './dropSpot';
import type {Slot} from './dropSpot';
import type {Spot} from './moves';

interface DragAreaProps {
  /** The dragged item's kind, or null when nothing is dragged. */
  dragging: 'line' | 'stanza' | null;
  /** Drawn under the pointer. */
  overlay: ReactNode;
  onStart: (id: string) => void;
  onMove: (to: Spot) => void;
  onDrop: () => void;
  onCancel: () => void;
  children: ReactNode;
}

const autoScroll = {threshold: {x: 0, y: 0.15}, layoutShiftCompensation: false};
const dropAnimation = {duration: 120, easing: 'ease-out'};
const accessibility = {
  // Reorder has its own live region.
  announcements: {
    onDragStart: () => undefined,
    onDragOver: () => undefined,
    onDragEnd: () => undefined,
    onDragCancel: () => undefined,
  },
  screenReaderInstructions: {draggable: ''},
};

export function DragArea({
  dragging,
  overlay,
  onStart,
  onMove,
  onDrop,
  onCancel,
  children,
}: DragAreaProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const topsRef = useRef(new Map<Element, number>());
  const sensors = useSensors(
    useSensor(MouseSensor, {activationConstraint: {distance: 5}}),
    useSensor(TouchSensor, {activationConstraint: {delay: 200, tolerance: 8}}),
  );

  // The rows that make way slide there. offsetTop ignores those slides.
  useLayoutEffect(() => {
    const before = topsRef.current;
    topsRef.current = new Map();
    if (!dragging || !listRef.current) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const element of slotElements(listRef.current, dragging)) {
      const top = element.offsetTop;
      const moved = (before.get(element) ?? top) - top;
      topsRef.current.set(element, top);
      if (moved === 0 || still) continue;
      element.animate(
        [{transform: `translateY(${moved}px)`}, {transform: 'none'}],
        {duration: 120, easing: 'ease-out', composite: 'add'},
      );
    }
  }, [dragging, children]);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function follow() {
    const list = listRef.current;
    const item = overlayRef.current;
    if (!dragging || !list || !item) return;
    const origin = list.getBoundingClientRect().top;
    const {top, bottom} = item.getBoundingClientRect();
    const slots = slotElements(list, dragging).map((element): Slot => ({
      kind: element.dataset.slot as Slot['kind'],
      held: element.hasAttribute('data-dragged'),
      top: element.offsetTop,
      height: element.offsetHeight,
    }));
    onMove(dropSpot(slots, top - origin, bottom - origin));
  }

  return (
    <DndContext
      sensors={sensors}
      autoScroll={autoScroll}
      accessibility={accessibility}
      onDragStart={({active}: DragStartEvent) => onStart(String(active.id))}
      onDragMove={follow}
      onDragEnd={onDrop}
      onDragCancel={onCancel}
    >
      <div ref={listRef} className="relative">
        {children}
      </div>
      <DragOverlay dropAnimation={calm ? null : dropAnimation}>
        {dragging && <div ref={overlayRef}>{overlay}</div>}
      </DragOverlay>
    </DndContext>
  );
}

function slotElements(list: HTMLElement, dragging: 'line' | 'stanza') {
  const kinds =
    dragging === 'stanza'
      ? '[data-slot="stanza"]'
      : '[data-slot="name"], [data-slot="line"]';
  return [...list.querySelectorAll<HTMLElement>(kinds)];
}

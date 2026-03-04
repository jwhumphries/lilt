import {useState} from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import {useEditorStore} from '../../store/editorStore';
import {reorderStanzas, reorderLines, moveLine} from '../../api/editor';
import SortableStanza, {StanzaDragOverlay} from './SortableStanza';
import {LineDragOverlay} from './SortableLine';

type DragItem =
  | {type: 'stanza'; id: number}
  | {type: 'line'; id: number; stanzaId: number};

export default function ReorderMode() {
  const {document, setStanzaOrder, setLineOrder, moveLineToStanza} =
    useEditorStore();
  const [activeItem, setActiveItem] = useState<DragItem | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {activationConstraint: {distance: 5}}),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragStart = ({active}: DragStartEvent) => {
    const type = active.data.current?.type as string;
    if (type === 'stanza') {
      setActiveItem({type: 'stanza', id: active.id as number});
    } else if (type === 'line') {
      setActiveItem({
        type: 'line',
        id: active.id as number,
        stanzaId: active.data.current?.stanzaId as number,
      });
    }
  };

  const handleDragEnd = async ({active, over}: DragEndEvent) => {
    setActiveItem(null);
    if (!over || !document || active.id === over.id) return;

    const activeType = active.data.current?.type as string | undefined;
    const overType = over.data.current?.type as string | undefined;

    if (activeType === 'stanza' && overType === 'stanza') {
      const ids = document.stanzas.map(s => s.id);
      const oldIdx = ids.indexOf(active.id as number);
      const newIdx = ids.indexOf(over.id as number);
      const newIds = arrayMove(ids, oldIdx, newIdx);
      const prev = document.stanzas.map(s => s.id);
      setStanzaOrder(newIds);
      try {
        await reorderStanzas(document.id, newIds);
      } catch {
        setStanzaOrder(prev);
      }
      return;
    }

    if (activeType === 'line') {
      const fromStanzaId = active.data.current?.stanzaId as number;
      const toStanzaId =
        overType === 'line'
          ? (over.data.current?.stanzaId as number)
          : (over.id as number);

      if (fromStanzaId === toStanzaId) {
        const stanza = document.stanzas.find(s => s.id === fromStanzaId);
        if (!stanza) return;
        const ids = stanza.lines.map(l => l.id);
        const oldIdx = ids.indexOf(active.id as number);
        const newIdx = ids.indexOf(over.id as number);
        if (newIdx === -1) return;
        const newIds = arrayMove(ids, oldIdx, newIdx);
        const prev = ids;
        setLineOrder(fromStanzaId, newIds);
        try {
          await reorderLines(document.id, fromStanzaId, newIds);
        } catch {
          setLineOrder(fromStanzaId, prev);
        }
      } else {
        const fromStanza = document.stanzas.find(s => s.id === fromStanzaId);
        const lineIdx =
          fromStanza?.lines.findIndex(l => l.id === (active.id as number)) ??
          -1;
        const prevAfterLineId =
          lineIdx > 0 ? fromStanza?.lines[lineIdx - 1]?.id : undefined;

        const afterLineId =
          overType === 'line' ? (over.id as number) : undefined;
        moveLineToStanza(
          active.id as number,
          fromStanzaId,
          toStanzaId,
          afterLineId,
        );
        try {
          await moveLine(
            document.id,
            active.id as number,
            toStanzaId,
            afterLineId,
          );
        } catch {
          moveLineToStanza(
            active.id as number,
            toStanzaId,
            fromStanzaId,
            prevAfterLineId,
          );
        }
      }
    }
  };

  if (!document) return null;

  const activeStanza =
    activeItem?.type === 'stanza'
      ? document.stanzas.find(s => s.id === activeItem.id)
      : null;
  const activeLine =
    activeItem?.type === 'line'
      ? document.stanzas
          .flatMap(s => s.lines)
          .find(l => l.id === activeItem.id)
      : null;
  const activeStanzaIndex =
    activeStanza
      ? document.stanzas.findIndex(s => s.id === activeStanza.id)
      : -1;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={e => void handleDragEnd(e)}
    >
      <SortableContext
        items={document.stanzas.map(s => s.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-4">
          {document.stanzas.map((stanza, idx) => (
            <SortableStanza key={stanza.id} stanza={stanza} index={idx} />
          ))}
        </div>
      </SortableContext>

      <DragOverlay dropAnimation={null}>
        {activeStanza && (
          <StanzaDragOverlay
            stanza={activeStanza}
            index={activeStanzaIndex}
          />
        )}
        {activeLine && <LineDragOverlay line={activeLine} />}
      </DragOverlay>
    </DndContext>
  );
}

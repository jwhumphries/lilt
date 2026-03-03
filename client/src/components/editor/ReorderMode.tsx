import {
  DndContext,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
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
import SortableStanza from './SortableStanza';

export default function ReorderMode() {
  const {document, setStanzaOrder, setLineOrder, moveLineToStanza} =
    useEditorStore();

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = async ({active, over}: DragEndEvent) => {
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
        // Reorder within same stanza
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
        // Move line to a different stanza — save original position for rollback.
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
          // Restore the line to its original position in the original stanza.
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

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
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
    </DndContext>
  );
}

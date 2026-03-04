import {useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import type {DocumentFull} from '../../api/documents';

type Line = DocumentFull['stanzas'][0]['lines'][0];

interface Props {
  line: Line;
  stanzaId: number;
}

export default function SortableLine({line, stanzaId}: Props) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} =
    useSortable({
      id: line.id,
      data: {type: 'line', stanzaId},
    });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(
          transform ? {...transform, x: 0} : null,
        ),
        transition,
        opacity: isDragging ? 0.3 : 1,
      }}
      className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 select-none"
    >
      <button
        className="cursor-grab text-xs text-text-muted/40 touch-none hover:text-text-muted active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label="drag line"
      >
        ⠿
      </button>
      <span className="flex-1 text-sm text-text">
        {line.content || (
          <span className="italic text-text-muted/40">empty line</span>
        )}
      </span>
    </div>
  );
}

export function LineDragOverlay({line}: {line: Line}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-primary bg-surface px-3 py-2 shadow-lg select-none">
      <span className="cursor-grabbing text-xs text-text-muted/40">⠿</span>
      <span className="flex-1 text-sm text-text">
        {line.content || (
          <span className="italic text-text-muted/40">empty line</span>
        )}
      </span>
    </div>
  );
}

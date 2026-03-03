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
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className="flex items-center gap-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md px-3 py-2 cursor-grab active:cursor-grabbing select-none"
      {...attributes}
      {...listeners}
    >
      <span className="text-[var(--color-text-muted)]/50 text-xs select-none">
        ⠿
      </span>
      <span className="text-sm text-[var(--color-text)] flex-1">
        {line.content || (
          <span className="text-[var(--color-text-muted)]/50 italic">
            empty line
          </span>
        )}
      </span>
    </div>
  );
}

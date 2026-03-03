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
      className="flex items-center gap-2 bg-surface border border-border rounded-md px-3 py-2 cursor-grab active:cursor-grabbing select-none"
      {...attributes}
      {...listeners}
    >
      <span className="text-text-muted/50 text-xs select-none">⠿</span>
      <span className="flex-1 text-sm text-text">
        {line.content || (
          <span className="text-text-muted/50 italic">empty line</span>
        )}
      </span>
    </div>
  );
}

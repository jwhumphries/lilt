import {
  useSortable,
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import type {DocumentFull} from '../../api/documents';
import SortableLine from './SortableLine';

type Stanza = DocumentFull['stanzas'][0];

interface Props {
  stanza: Stanza;
  index: number;
}

export default function SortableStanza({stanza, index}: Props) {
  const {attributes, listeners, setNodeRef, transform, transition, isDragging} =
    useSortable({
      id: stanza.id,
      data: {type: 'stanza'},
    });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg p-3 space-y-1.5"
      data-stanza-id={stanza.id}
    >
      <div className="flex items-center gap-2 mb-2">
        <button
          className="text-[var(--color-text-muted)]/50 hover:text-[var(--color-text-muted)] cursor-grab active:cursor-grabbing touch-none"
          {...attributes}
          {...listeners}
          aria-label="drag stanza"
        >
          ⠿⠿
        </button>
        <span className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
          {stanza.title ?? `Stanza ${index + 1}`}
        </span>
      </div>

      <SortableContext
        items={stanza.lines.map(l => l.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-1.5">
          {stanza.lines.map(line => (
            <SortableLine key={line.id} line={line} stanzaId={stanza.id} />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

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
        transform: CSS.Transform.toString(
          transform ? {...transform, x: 0} : null,
        ),
        transition,
        opacity: isDragging ? 0.3 : 1,
      }}
      className="space-y-1.5 rounded-lg border border-border bg-bg p-3"
      data-stanza-id={stanza.id}
    >
      <div className="mb-2 flex items-center gap-2">
        <button
          className="cursor-grab text-text-muted/40 touch-none hover:text-text-muted active:cursor-grabbing"
          {...attributes}
          {...listeners}
          aria-label="drag stanza"
        >
          ⠿⠿
        </button>
        <span className="text-xs font-medium uppercase tracking-wide text-text-muted">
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

export function StanzaDragOverlay({
  stanza,
  index,
}: {
  stanza: Stanza;
  index: number;
}) {
  return (
    <div className="space-y-1.5 rounded-lg border border-primary bg-bg p-3 shadow-lg">
      <div className="mb-2 flex items-center gap-2">
        <span className="cursor-grabbing text-text-muted/40">⠿⠿</span>
        <span className="text-xs font-medium uppercase tracking-wide text-text-muted">
          {stanza.title ?? `Stanza ${index + 1}`}
        </span>
      </div>
      <div className="space-y-1.5">
        {stanza.lines.map(line => (
          <div
            key={line.id}
            className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2"
          >
            <span className="text-xs text-text-muted/40">⠿</span>
            <span className="flex-1 text-sm text-text">
              {line.content || (
                <span className="italic text-text-muted/40">empty line</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

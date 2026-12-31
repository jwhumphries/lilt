import {useDraggable} from '@dnd-kit/core';
import type {ReactNode} from 'react';
import {itemClass} from './itemState';
import type {ItemState} from './itemState';
import {StanzaName} from './StanzaName';

interface StanzaBlockProps {
  id: string;
  heading: string | null;
  at: number;
  state: ItemState;
  onSelect: (at: number, whole: boolean) => void;
  /** Takes the place of the heading while it is being named. */
  nameInput: ReactNode;
  menu: ReactNode;
  children: ReactNode;
}

export function StanzaBlock({
  id,
  heading,
  at,
  state,
  onSelect,
  nameInput,
  menu,
  children,
}: StanzaBlockProps) {
  const {setNodeRef, listeners} = useDraggable({id});

  return (
    <section
      ref={setNodeRef}
      data-slot="stanza"
      data-dragged={state === 'dragged' ? '' : undefined}
      className={`mb-[14px] border-2 px-3 py-[10px] ${looks[state]}`}
    >
      <div data-slot="name" className="relative mr-7">
        {nameInput ?? (
          // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events -- useReorder reads the keys
          <div
            role="button"
            tabIndex={state === 'idle' ? -1 : 0}
            aria-pressed={state === 'held' || state === 'dragged'}
            data-selected={state === 'idle' ? undefined : ''}
            className={`${itemClass} px-[14px] pb-1 text-[16px] wrap-anywhere text-muted`}
            onClick={() => onSelect(at, true)}
            {...listeners}
          >
            <StanzaName heading={heading} />
          </div>
        )}
        {menu}
      </div>
      {children}
    </section>
  );
}

const looks = {
  idle: 'border-transparent',
  selected: 'border-base-content',
  held: 'border-primary bg-wash',
  dragged: 'border-base-300 bg-wash opacity-40',
};

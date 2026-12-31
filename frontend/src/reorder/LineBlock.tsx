import {useDraggable} from '@dnd-kit/core';
import {memo} from 'react';
import type {ReactNode} from 'react';
import {LineFace} from './LineFace';
import type {LineFaceProps} from './LineFace';
import {itemClass} from './itemState';
import type {ItemState} from './itemState';

interface LineBlockProps extends LineFaceProps {
  id: string;
  at: number;
  state: ItemState;
  onSelect: (at: number, whole: boolean) => void;
  menu: ReactNode;
}

export const LineBlock = memo(
  ({id, at, state, onSelect, menu, color, ...face}: LineBlockProps) => {
    const {setNodeRef, listeners} = useDraggable({id});

    return (
      <div
        ref={setNodeRef}
        data-slot="line"
        data-dragged={state === 'dragged' ? '' : undefined}
        className="relative my-[5px]"
      >
        {/* eslint-disable-next-line jsx-a11y-x/click-events-have-key-events -- useReorder reads the keys */}
        <div
          role="button"
          tabIndex={state === 'idle' ? -1 : 0}
          aria-pressed={state === 'held' || state === 'dragged'}
          data-selected={state === 'idle' ? undefined : ''}
          className={`${itemClass} border-2 ${looks[state]}`}
          onClick={() => onSelect(at, false)}
          {...listeners}
        >
          {/* Rhyme colours would not show on the primary colour. */}
          <LineFace {...face} color={state === 'held' ? undefined : color} />
        </div>
        {menu}
      </div>
    );
  },
);

const looks = {
  idle: 'border-base-300 bg-raised',
  selected: 'border-base-content bg-raised',
  held: 'translate-x-[14px] border-primary bg-primary text-primary-content transition-transform duration-[120ms] motion-reduce:transition-none',
  dragged: 'border-base-300 bg-wash opacity-40',
};

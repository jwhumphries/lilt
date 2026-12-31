import {useEffectEvent, useLayoutEffect, useRef} from 'react';
import type {MouseEvent} from 'react';
import {useEditor} from '../editor/context';
import {keyHint} from '../editor/keys';
import {bringBack, scratchpadFor} from './scratchpadLines';

interface ScratchpadProps {
  onClose: () => void;
  /** Vim's mode while the focus is in the scratchpad, and null otherwise. */
  onMode?: (name: string | null) => void;
}

/** Focus it with `scratchpadFor(editor).focus()`. */
export function Scratchpad({onClose, onMode}: ScratchpadProps) {
  const editor = useEditor();
  const parentRef = useRef<HTMLDivElement>(null);
  const reportMode = useEffectEvent((name: string | null) => onMode?.(name));

  useLayoutEffect(() => {
    if (!parentRef.current) return undefined;
    return scratchpadFor(editor).mount(parentRef.current, name =>
      reportMode(name),
    );
  }, [editor]);

  return (
    <aside
      aria-label="Scratchpad"
      className="flex w-[290px] flex-none flex-col border-l-2 border-base-300 bg-base-100 pt-[7vh] narrow:absolute narrow:inset-0 narrow:z-10 narrow:w-auto narrow:border-l-0"
    >
      <div className="mb-[14px] flex items-baseline justify-between pr-3 pl-[22px]">
        <h2 className="text-[18px] font-semibold">Scratchpad</h2>
        <button
          type="button"
          className="bar-button text-muted"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      <div ref={parentRef} className="min-h-0 flex-1" />
      <div className="px-3 py-[7px]">
        <button
          type="button"
          className="bar-button text-muted"
          onMouseDown={keepFocus}
          onClick={() => bringBack(editor)}
        >
          Bring back
          <kbd aria-hidden="true">{keyHint('Alt-s')}</kbd>
        </button>
      </div>
    </aside>
  );
}

// A click must not take the cursor out of the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

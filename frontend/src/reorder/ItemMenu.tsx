import {useEffect, useRef, useState} from 'react';
import type {FocusEvent, KeyboardEvent, MouseEvent} from 'react';

export interface MenuItem {
  label: string;
  keyHint?: string;
  run: () => void;
}

interface ItemMenuProps {
  items: MenuItem[];
  label?: string;
  tabIndex?: number;
  /** Runs when the menu closes and focus should go back to the item. */
  onClose: () => void;
}

export function ItemMenu({
  items,
  label = 'Actions',
  tabIndex,
  onClose,
}: ItemMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    menu?.querySelector('button')?.focus({preventScroll: true});
    menu?.scrollIntoView({block: 'nearest'});
  }, [open]);

  function close() {
    setOpen(false);
    onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const at = buttons.findIndex(button => button === document.activeElement);
    const to = {
      ArrowDown: at + 1,
      j: at + 1,
      ArrowUp: at - 1,
      k: at - 1,
      Home: 0,
      End: -1,
    }[event.key];
    if (to !== undefined) buttons.at(to % buttons.length)?.focus();
    else if (event.key === 'Escape' || event.key === 'Tab') close();
    else return;
    event.preventDefault();
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  return (
    <div className="absolute top-0 left-full h-full" onBlur={onBlur}>
      <button
        type="button"
        tabIndex={tabIndex}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-full max-h-[49px] w-7 cursor-pointer items-center justify-center text-muted hover:text-base-content focus-visible:-outline-offset-2"
        onMouseDown={keepFocus}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <svg width="4" height="16" fill="currentColor" aria-hidden="true">
          <path d="M0 0h4v4H0zM0 6h4v4H0zM0 12h4v4H0z" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          tabIndex={-1}
          aria-label={label}
          className="absolute top-full right-0 z-10 w-[230px] scroll-my-4 border-2 border-base-300 bg-raised p-1 font-display text-[14px]"
          onKeyDown={onKeyDown}
          onMouseDown={keepFocus}
        >
          {items.map(({label, keyHint, run}) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="flex w-full cursor-pointer justify-between px-3 py-[6px] text-left outline-none hover:bg-wash focus:bg-wash"
              onClick={() => {
                close();
                run();
              }}
            >
              {label}
              {keyHint && (
                <kbd aria-hidden="true" className="font-[inherit] text-muted">
                  {keyHint}
                </kbd>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Safari does not focus a clicked button, so the menu would close too early.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

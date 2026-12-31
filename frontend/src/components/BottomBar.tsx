import type {MouseEvent} from 'react';

export interface BarItem {
  id: string;
  label: string;
  keyHint?: string;
  pressed?: boolean;
  /** Only for those who may have no keyboard: a touch screen or a phone. */
  touchOnly?: boolean;
}

interface BottomBarProps {
  mode: string;
  toggles: BarItem[];
  actions: BarItem[];
  /** On a narrow page these stay in reach while the rest scrolls. */
  pinned: BarItem[];
  hint?: string;
  /** Takes its place where there may be no keyboard. */
  touchHint?: string;
  status?: string;
  /** What the writer can do about `status`. */
  choices?: BarItem[];
  /** How saving goes. Empty keeps its room while `status` says more. */
  progress?: string;
  zen: boolean;
  onPress: (id: string) => void;
}

export function BottomBar({
  mode,
  toggles,
  actions,
  pinned,
  hint,
  touchHint,
  status,
  choices = [],
  progress,
  zen,
  onPress,
}: BottomBarProps) {
  return (
    <footer className="bar">
      <div className="bar-status">
        <p role="status">{status}</p>
        {choices.length > 0 && (
          <div className="bar-group">
            <BarButtons items={choices} onPress={onPress} />
          </div>
        )}
      </div>
      <div className="bar-row">
        <div className="bar-scroll">
          <span className="bar-mode">{mode}</span>
          {/* Hidden, not removed, so zen does not change the bar's height. */}
          <div
            className="contents"
            style={{visibility: zen ? 'hidden' : undefined}}
          >
            {progress !== undefined && (
              <span className="bar-progress">{progress}</span>
            )}
            {toggles.length > 0 && (
              <div role="group" aria-label="Overlays" className="bar-group">
                <BarButtons items={toggles} onPress={onPress} />
              </div>
            )}
            {hint && <span className="bar-hint">{hint}</span>}
            {touchHint && <span className="bar-touch-hint">{touchHint}</span>}
            <div className="bar-group ml-auto">
              <BarButtons items={actions} onPress={onPress} />
            </div>
          </div>
        </div>
        <div className="bar-group bar-pinned">
          <BarButtons items={pinned} onPress={onPress} />
        </div>
      </div>
    </footer>
  );
}

interface BarButtonsProps {
  items: BarItem[];
  onPress: (id: string) => void;
}

function BarButtons({items, onPress}: BarButtonsProps) {
  return items.map(({id, label, keyHint, pressed, touchOnly}) => (
    <button
      key={id}
      type="button"
      className={touchOnly ? 'bar-button bar-touch' : 'bar-button'}
      aria-pressed={pressed}
      onMouseDown={keepFocus}
      onClick={() => onPress(id)}
    >
      {label}
      {keyHint && <kbd aria-hidden="true">{keyHint}</kbd>}
    </button>
  ));
}

// A click must not take the cursor out of the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

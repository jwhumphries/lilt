import type {MouseEvent} from 'react';

export interface BarItem {
  id: string;
  label: string;
  keyHint?: string;
  pressed?: boolean;
}

interface BottomBarProps {
  mode: string;
  toggles: BarItem[];
  actions: BarItem[];
  hint?: string;
  status?: string;
  zen: boolean;
  onPress: (id: string) => void;
}

export function BottomBar({
  mode,
  toggles,
  actions,
  hint,
  status,
  zen,
  onPress,
}: BottomBarProps) {
  return (
    <footer className="bar">
      <p role="status" className="bar-status">
        {status}
      </p>
      <div className="bar-row">
        <span className="bar-mode">{mode}</span>
        {/* Hidden, not removed, so zen does not change the bar's height. */}
        <div
          className="contents"
          style={{visibility: zen ? 'hidden' : undefined}}
        >
          {toggles.length > 0 && (
            <div role="group" aria-label="Overlays" className="bar-group">
              {toggles.map(toggle => (
                <BarButton
                  key={toggle.id}
                  {...toggle}
                  onClick={() => onPress(toggle.id)}
                />
              ))}
            </div>
          )}
          {hint && <span>{hint}</span>}
          <div className="bar-group ml-auto">
            {actions.map(action => (
              <BarButton
                key={action.id}
                {...action}
                onClick={() => onPress(action.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

interface BarButtonProps extends Omit<BarItem, 'id'> {
  onClick: () => void;
}

function BarButton({label, keyHint, pressed, onClick}: BarButtonProps) {
  return (
    <button
      type="button"
      className="bar-button"
      aria-pressed={pressed}
      onMouseDown={keepFocus}
      onClick={onClick}
    >
      {label}
      {keyHint && <kbd aria-hidden="true">{keyHint}</kbd>}
    </button>
  );
}

// A click must not take the cursor out of the text.
function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

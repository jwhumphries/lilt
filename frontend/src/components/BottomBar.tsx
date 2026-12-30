import type {MouseEvent} from 'react';

export interface BarToggle<Id extends string = string> {
  id: Id;
  label: string;
  keyHint: string;
  pressed: boolean;
}

export interface BarAction<Id extends string = string> {
  id: Id;
  label: string;
  keyHint?: string;
  pressed?: boolean;
}

interface BottomBarProps<ToggleId extends string, ActionId extends string> {
  mode: string;
  toggles: Array<BarToggle<ToggleId>>;
  actions: Array<BarAction<ActionId>>;
  hint?: string;
  status?: string;
  zen: boolean;
  onToggle: (id: ToggleId) => void;
  onAction: (id: ActionId) => void;
}

export function BottomBar<ToggleId extends string, ActionId extends string>({
  mode,
  toggles,
  actions,
  hint,
  status,
  zen,
  onToggle,
  onAction,
}: BottomBarProps<ToggleId, ActionId>) {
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
                  onClick={() => onToggle(toggle.id)}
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
                onClick={() => onAction(action.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}

interface BarButtonProps {
  label: string;
  keyHint?: string;
  pressed?: boolean;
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

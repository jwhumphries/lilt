import {useId, useState} from 'react';
import type {KeyboardEvent, PointerEvent} from 'react';
import {count, dayText} from './format';

interface DayChartProps {
  title: string;
  /** Oldest first, up to today. Null for a day before counting began. */
  days: Array<{day: string; value: number | null}>;
}

const steps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  Home: -Infinity,
  End: Infinity,
};

/** Bars for each day. The one pointed at, or chosen with the arrows, is read out. */
export function DayChart({title, days}: DayChartProps) {
  const titleId = useId();
  const last = days.length - 1;
  const [chosen, setChosen] = useState<number | null>(null);
  const index = Math.min(chosen ?? last, last);
  const today = days[last]!.day;
  const most = Math.max(1, ...days.map(({value}) => value ?? 0));
  const {day, value} = days[index]!;
  const readout = `${dayText(day, today)}: ${value === null ? 'not counted' : count(value)}`;

  function onKeyDown(event: KeyboardEvent) {
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    setChosen(Math.max(0, Math.min(index + step, last)));
  }

  function onPointerMove({currentTarget, clientX}: PointerEvent) {
    const {left, width} = currentTarget.getBoundingClientRect();
    const at = Math.floor(((clientX - left) / width) * days.length);
    setChosen(Math.max(0, Math.min(at, last)));
  }

  return (
    <div>
      <div className="mb-2 flex justify-between gap-4">
        <h3 id={titleId} className="font-semibold">
          {title}
        </h3>
        <p className="text-muted tabular-nums">{readout}</p>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-labelledby={titleId}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={index}
        aria-valuetext={readout}
        className="flex h-20 touch-pan-y items-end border-b-2 border-base-300"
        onKeyDown={onKeyDown}
        onBlur={() => setChosen(null)}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setChosen(null)}
      >
        {days.map((bar, at) => (
          <div key={bar.day} className="flex h-full flex-1 items-end px-px">
            {Boolean(bar.value) && (
              <div
                className={`min-h-0.5 w-full ${at === chosen ? 'bg-base-content' : 'bg-primary'}`}
                style={{height: `${(bar.value! / most) * 100}%`}}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-muted">
        <span>{dayText(days[0]!.day, today)}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

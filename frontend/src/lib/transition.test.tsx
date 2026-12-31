import {act, fireEvent, render, screen} from '@testing-library/react';
import {useState} from 'react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {runTransition} from './transition';
import type {TransitionKind} from './transition';

function Screen({
  kind = 'mode',
  now,
}: {
  kind?: TransitionKind;
  now?: () => void;
}) {
  const [name, setName] = useState('Write');
  const reorder = () =>
    runTransition({kind, now, render: () => setName('Reorder')});
  return (
    <button type="button" onClick={reorder}>
      {name}
    </button>
  );
}

// Like a browser, runs the callback later; the test decides when.
function stubViewTransitions() {
  const callbacks: Array<() => void> = [];
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: (callback: () => void) => {
      callbacks.push(callback);
      return {ready: Promise.reject(new DOMException('skipped'))};
    },
  });
  return callbacks;
}

afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
  delete document.documentElement.dataset.transition;
});

describe('runTransition', () => {
  it('sets state at once and renders once the old screen is captured', () => {
    const callbacks = stubViewTransitions();
    const now = vi.fn();
    render(<Screen now={now} />);

    fireEvent.click(screen.getByRole('button'));
    expect(now).toHaveBeenCalledOnce();
    expect(screen.getByRole('button')).toHaveTextContent('Write');
    expect(document.documentElement.dataset.transition).toBe('mode');

    let during = '';
    act(() => {
      callbacks[0]?.();
      during = document.body.textContent;
    });
    expect(during).toBe('Reorder');
  });

  it('renders directly where view transitions are missing', () => {
    const now = vi.fn();
    render(<Screen kind="page" now={now} />);
    fireEvent.click(screen.getByRole('button'));
    expect(now).toHaveBeenCalledOnce();
    expect(screen.getByRole('button')).toHaveTextContent('Reorder');
  });

  it('renders directly with reduced motion', () => {
    const callbacks = stubViewTransitions();
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    render(<Screen />);
    fireEvent.click(screen.getByRole('button'));
    expect(callbacks).toHaveLength(0);
    expect(screen.getByRole('button')).toHaveTextContent('Reorder');
  });
});

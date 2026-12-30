import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import {BottomBar} from './BottomBar';

const props = {
  mode: 'Write',
  toggles: [
    {id: 'rhyme', label: 'Rhyme', keyHint: '⌥1', pressed: true},
    {id: 'words', label: 'Words', keyHint: '⌥4', pressed: false},
  ],
  actions: [
    {id: 'scratchpad', label: 'Scratchpad', keyHint: '⌘/', pressed: false},
    {id: 'palette', label: 'Commands', keyHint: '⌘K'},
  ],
  zen: false,
  onToggle: () => {},
  onAction: () => {},
};

describe('BottomBar', () => {
  it('shows which toggles are on', () => {
    render(<BottomBar {...props} />);
    expect(screen.getByRole('button', {name: 'Rhyme'})).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', {name: 'Words'})).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', {name: 'Commands'})).not.toHaveAttribute(
      'aria-pressed',
    );
  });

  it('reports clicks by id and leaves focus in the text', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const onAction = vi.fn();
    render(
      <>
        <textarea aria-label="Lyrics" />
        <BottomBar {...props} onToggle={onToggle} onAction={onAction} />
      </>,
    );
    await user.click(screen.getByLabelText('Lyrics'));
    await user.click(screen.getByRole('button', {name: 'Words'}));
    await user.click(screen.getByRole('button', {name: 'Commands'}));

    expect(onToggle.mock.calls).toEqual([['words']]);
    expect(onAction.mock.calls).toEqual([['palette']]);
    expect(screen.getByLabelText('Lyrics')).toHaveFocus();
  });

  it('shows only the mode name and any warning in zen', () => {
    render(<BottomBar {...props} mode="Zen" status="Not saved" zen />);
    expect(screen.getByText('Zen')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Not saved');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

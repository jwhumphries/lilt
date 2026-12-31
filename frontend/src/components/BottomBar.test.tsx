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
  ],
  pinned: [{id: 'palette', label: 'Commands', keyHint: '⌘K'}],
  zen: false,
  onPress: () => {},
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
    const onPress = vi.fn();
    render(
      <>
        <textarea aria-label="Lyrics" />
        <BottomBar {...props} onPress={onPress} />
      </>,
    );
    await user.click(screen.getByLabelText('Lyrics'));
    await user.click(screen.getByRole('button', {name: 'Words'}));
    await user.click(screen.getByRole('button', {name: 'Commands'}));

    expect(onPress.mock.calls).toEqual([['words'], ['palette']]);
    expect(screen.getByLabelText('Lyrics')).toHaveFocus();
  });

  it('shows only the mode name and any warning in zen', () => {
    render(
      <BottomBar {...props} pinned={[]} mode="Zen" status="Not saved" zen />,
    );
    expect(screen.getByText('Zen')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Not saved');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

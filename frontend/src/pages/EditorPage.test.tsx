import {fireEvent, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {StrictMode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {
  defaultSettings,
  getSettings,
  updateSettings,
} from '../storage/settings';
import {renderWithProviders, stubSignedOut} from '../test/utils';
import {HomePage} from './HomePage';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('love L AH1 V\n')),
}));

function open() {
  return renderWithProviders(
    <StrictMode>
      <HomePage />
    </StrictMode>,
  );
}

beforeEach(() => {
  stubSignedOut();
  localStorage.clear();
  updateSettings(defaultSettings);
});

describe('EditorPage', () => {
  it('mounts one editor under StrictMode, focused and labelled', () => {
    open();
    expect(document.querySelectorAll('.cm-editor')).toHaveLength(1);
    expect(screen.getByRole('textbox', {name: 'Lyrics'})).toHaveFocus();
    expect(screen.getByPlaceholderText('Untitled')).toHaveValue('');
  });

  it('keeps the text of a session that ended', async () => {
    const user = userEvent.setup();
    const {unmount} = open();
    await user.type(screen.getByRole('textbox', {name: 'Title'}), 'Porch');
    unmount();
    expect(document.querySelector('.cm-editor')).toBeNull();

    open();
    expect(screen.getByRole('textbox', {name: 'Title'})).toHaveValue('Porch');
  });

  it('moves from the title into the text with Enter and Down', async () => {
    const user = userEvent.setup();
    open();
    for (const key of ['{Enter}', '{ArrowDown}']) {
      await user.click(screen.getByRole('textbox', {name: 'Title'}));
      await user.keyboard(key);
      expect(screen.getByRole('textbox', {name: 'Lyrics'})).toHaveFocus();
    }
  });

  it('toggles an overlay once per key, wherever the focus is', () => {
    // happy-dom calls every Alt key AltGraph, as Firefox does on a Mac.
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh');
    open();
    const places = [
      screen.getByRole('textbox', {name: 'Lyrics'}),
      screen.getByRole('textbox', {name: 'Title'}),
      document.body,
    ];
    for (const place of places) {
      const before = getSettings().overlays.words;
      fireEvent.keyDown(place, {key: '¢', code: 'Digit4', altKey: true});
      expect(getSettings().overlays.words).toBe(!before);
    }
  });

  it('shows the overlays and actions in the bar', async () => {
    const user = userEvent.setup();
    open();
    const names = screen.getAllByRole('button').map(b => b.textContent);
    expect(names).toHaveLength(9);
    const stress = screen.getByRole('button', {name: 'Stress'});
    await user.click(stress);
    expect(stress).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', {name: 'Lyrics'})).toHaveFocus();
  });

  it('leaves zen by touch, where there may be no keyboard', async () => {
    const user = userEvent.setup();
    open();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh');
    fireEvent.keyDown(document.body, {key: '0', code: 'Digit0', altKey: true});
    expect(screen.queryByRole('button', {name: 'Commands'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Leave zen'}));
    expect(screen.getByRole('button', {name: 'Commands'})).toBeVisible();
    expect(screen.getByRole('textbox', {name: 'Lyrics'})).toHaveFocus();
  });

  it('keeps Write pinned beside Commands in Reorder', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', {name: 'Reorder'}));
    const write = await screen.findByRole('button', {name: 'Write'});
    const commands = screen.getByRole('button', {name: 'Commands'});
    expect(write.parentElement).toBe(commands.parentElement);
    await user.click(write);
    const reorder = await screen.findByRole('button', {name: 'Reorder'});
    expect(reorder.nextElementSibling).toBeNull();
  });

  it('says why a long title was refused', () => {
    open();
    const title = screen.getByRole('textbox', {name: 'Title'});
    fireEvent.change(title, {target: {value: 'a'.repeat(201)}});
    expect(title).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent(/over 200 characters/);
  });
});

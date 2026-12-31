import {fireEvent, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {EditorPage} from '../pages/EditorPage';
import {
  defaultSettings,
  getSettings,
  updateSettings,
} from '../storage/settings';
import {renderWithProviders} from '../test/utils';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

const lyrics = () => screen.getByRole('textbox', {name: 'Lyrics'});
const title = () => screen.getByRole('textbox', {name: 'Title'});
const filter = () => screen.getByRole('combobox', {name: 'Type a command'});
const options = () => screen.getAllByRole('option').map(o => o.textContent);
const picked = () => screen.getByRole('option', {selected: true}).textContent;
const saved = () => localStorage.getItem('lilt:draft') ?? '';

function open(
  text: {title?: string; content?: string; scratchpad?: string} = {},
) {
  const draft = {v: 1, title: '', content: '', scratchpad: '', updatedAt: 'x'};
  localStorage.setItem('lilt:draft', JSON.stringify({...draft, ...text}));
  // userEvent.setup replaces the clipboard, so tests stub it after this.
  const user = userEvent.setup();
  renderWithProviders(<EditorPage />);
  return user;
}

function openPalette(from: Element = document.activeElement!) {
  fireEvent.keyDown(from, {key: 'k', code: 'KeyK', metaKey: true});
}

function pressOutside() {
  fireEvent.mouseDown(screen.getByRole('dialog'));
}

// happy-dom sends it at once, which lands inside CodeMirror's own update.
// Browsers send it later.
document.addEventListener('selectionchange', event =>
  event.stopImmediatePropagation(),
);

beforeEach(() => {
  localStorage.clear();
  updateSettings(defaultSettings);
  // happy-dom calls every Alt key AltGraph, as Firefox does on a Mac.
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh');
});

describe('the palette', () => {
  it('opens by key from the text, the title and the page', () => {
    open();
    for (const place of [lyrics(), title(), document.body]) {
      openPalette(place);
      expect(filter()).toBeInTheDocument();
      pressOutside();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
  });

  it('is gone at once after Escape, so the next key acts', () => {
    open();
    openPalette();
    // What a browser sends for Escape, before it closes the dialog.
    fireEvent(screen.getByRole('dialog'), new Event('cancel'));
    openPalette();
    expect(filter()).toBeInTheDocument();
  });

  it('gives the focus back to the title', () => {
    open();
    title().focus();
    openPalette();
    filter().focus();
    pressOutside();
    expect(title()).toHaveFocus();
  });

  it('finds commands by every typed word', async () => {
    const user = open();
    openPalette();
    await user.type(filter(), 'syll show');
    expect(options()).toEqual(['Show word syllables⌥3']);
    await user.clear(filter());
    await user.type(filter(), 'xyz');
    expect(screen.getByText('No command matches that.')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(filter()).toBeInTheDocument();
  });

  it('picks with Up and Down, runs with Enter, returns the focus', async () => {
    const user = open();
    openPalette();
    await user.type(filter(), 'theme');
    expect(picked()).toBe('Light theme');
    await user.keyboard('{ArrowUp}');
    expect(picked()).toBe('System theme');
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(getSettings().theme).toBe('dark');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(lyrics()).toHaveFocus();
  });

  it('works by mouse, from the bar', async () => {
    const user = open();
    await user.click(screen.getByRole('button', {name: 'Commands'}));
    await user.click(screen.getByRole('option', {name: /Show stress/}));
    expect(getSettings().overlays.stress).toBe(true);
    expect(lyrics()).toHaveFocus();
    openPalette();
    expect(options()).toContain('Hide stress⌥6');
  });

  it('names commands by what they would do now', async () => {
    const user = open();
    openPalette();
    await user.type(filter(), 'vim{Enter}');
    expect(getSettings().vim).toBe(true);
    openPalette();
    expect(options()).toContain('Turn off vim keys');
  });

  it('keeps app keys from acting behind it', () => {
    open();
    openPalette();
    const typed = fireEvent.keyDown(filter(), {
      key: '¡',
      code: 'Digit1',
      altKey: true,
    });
    expect(typed).toBe(false);
    expect(getSettings().overlays.rhyme).toBe(true);
  });
});

describe('copy all text', () => {
  async function copy(user: ReturnType<typeof open>, writeText: () => unknown) {
    const clipboard = {writeText: vi.fn(writeText)};
    vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(
      clipboard as unknown as Clipboard,
    );
    openPalette();
    await user.type(filter(), 'copy{Enter}');
    return clipboard.writeText;
  }

  it('copies the title and the lyrics', async () => {
    const user = open({title: 'Porch', content: 'one\ntwo'});
    const writeText = await copy(user, () => Promise.resolve());
    expect(writeText).toHaveBeenCalledWith('Porch\n\none\ntwo');
    expect(screen.getByRole('status')).toHaveTextContent(/^Copied/);
  });

  it('says when it could not', async () => {
    const user = open({content: 'one'});
    await copy(user, () => Promise.reject(new Error('denied')));
    expect(await screen.findByText(/^Not copied/)).toBeInTheDocument();
  });

  it('leaves the clipboard alone when there is no text', async () => {
    const user = open();
    const writeText = await copy(user, () => Promise.resolve());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(/nothing to copy/);
  });
});

describe('start over', () => {
  async function ask() {
    const user = open({title: 'Porch', content: 'one'});
    openPalette();
    await user.type(filter(), 'start over{Enter}');
    expect(screen.getByRole('dialog')).toHaveTextContent(/cannot undo/);
    expect(title()).toHaveValue('Porch');
    return user;
  }

  it('changes nothing unless confirmed', async () => {
    const user = await ask();
    await user.click(screen.getByRole('button', {name: 'Keep writing'}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(saved()).toContain('Porch');
    expect(lyrics()).toHaveFocus();
  });

  it('erases everything once confirmed', async () => {
    const user = await ask();
    await user.click(screen.getByRole('button', {name: 'Erase everything'}));
    expect(title()).toHaveValue('');
    expect(saved()).not.toMatch(/Porch|one/);
    expect(lyrics()).toHaveFocus();
  });
});

describe('the scratchpad', () => {
  const pad = () => screen.getByRole('textbox', {name: 'Scratchpad'});
  const toggle = () =>
    fireEvent.keyDown(document.activeElement!, {
      key: '/',
      code: 'Slash',
      metaKey: true,
    });
  const move = () =>
    fireEvent.keyDown(document.activeElement!, {
      key: 'ß',
      code: 'KeyS',
      altKey: true,
    });

  it('shows and hides by key and from the bar, and the focus follows', async () => {
    const user = open();
    toggle();
    expect(pad()).toHaveFocus();
    const button = screen.getByRole('button', {name: 'Scratchpad'});
    expect(button).toHaveAttribute('aria-pressed', 'true');
    toggle();
    expect(lyrics()).toHaveFocus();
    await user.click(button);
    expect(pad()).toHaveFocus();
    await user.click(screen.getByRole('button', {name: 'Close'}));
    expect(lyrics()).toHaveFocus();
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('opens for a sent line without taking the focus', () => {
    open({content: 'one\ntwo'});
    move();
    expect(lyrics()).toHaveFocus();
    expect(pad()).toHaveTextContent('one');
    expect(lyrics()).toHaveTextContent('two');
  });

  it('stays closed for a sent line on a narrow page, and says so', () => {
    open({content: 'one\ntwo'});
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    move();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Sent to the scratch');
  });

  it('brings a line back when the focus is there, from the palette too', async () => {
    const user = open({content: 'one', scratchpad: 'spare\nother'});
    toggle();
    move();
    expect(lyrics()).toHaveTextContent('onespare');
    openPalette();
    expect(options()).toContain('Bring line back from scratchpad⌥S');
    await user.type(filter(), 'bring{Enter}');
    expect(lyrics()).toHaveTextContent('onespareother');
    expect(pad()).toHaveFocus();
    toggle();
    openPalette();
    expect(options()).toContain('Send line to scratchpad⌥S');
  });
});

it('lists every key in the shortcuts', async () => {
  const user = open();
  openPalette();
  await user.type(filter(), 'shortcuts{Enter}');
  const dialog = within(screen.getByRole('dialog'));
  const terms = dialog.getAllByRole('term').map(term => term.textContent);
  expect(terms).toEqual([
    'Rhyme',
    'Line syllables',
    'Word syllables',
    'Words',
    'Alliteration',
    'Stress',
    'Zen',
    'Scratchpad',
    'Send line to scratchpad, or bring it back',
    'Commands',
    'Move the line up',
    'Move the line down',
    'Undo',
    'Redo',
  ]);
  expect(dialog.getByText('⌥↑')).toBeInTheDocument();
  await user.click(dialog.getByRole('button', {name: 'Close'}));
  expect(lyrics()).toHaveFocus();
});

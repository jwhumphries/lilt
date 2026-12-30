import {act, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

const key = 'lilt:settings';

// The store reads storage once, when it loads; each test loads it afresh.
async function loadHook() {
  vi.resetModules();
  const {useSettings} = await import('./useSettings');
  const {defaultSettings, getSettings} = await import('../storage/settings');

  function Reader({name}: {name: string}) {
    const [{theme, vim}] = useSettings();
    return (
      <p aria-label={name}>
        {theme} {vim ? 'vim' : 'plain'}
      </p>
    );
  }
  function Writer() {
    const [settings, update] = useSettings();
    return (
      <>
        <button type="button" onClick={() => update({theme: 'dark'})}>
          Dark
        </button>
        <button type="button" onClick={() => update({theme: 'system'})}>
          System
        </button>
        <button type="button" onClick={() => update({vim: !settings.vim})}>
          Vim
        </button>
      </>
    );
  }
  return {Reader, Writer, defaultSettings, getSettings};
}

const theme = () => document.documentElement.dataset.theme;

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('useSettings', () => {
  it('starts with rhyme and line syllables on, vim off, system theme', async () => {
    const {getSettings} = await loadHook();
    expect(getSettings()).toEqual({
      v: 1,
      theme: 'system',
      vim: false,
      overlays: {
        rhyme: true,
        lineSyllables: true,
        wordSyllables: false,
        words: false,
        alliteration: false,
        stress: false,
      },
    });
    expect(theme()).toBeUndefined();
  });

  it('changes every component, storage and the page together', async () => {
    const user = userEvent.setup();
    const {Reader, Writer} = await loadHook();
    render(
      <>
        <Reader name="one" />
        <Reader name="two" />
        <Writer />
      </>,
    );

    await user.click(screen.getByRole('button', {name: 'Dark'}));
    await user.click(screen.getByRole('button', {name: 'Vim'}));

    expect(screen.getByLabelText('one')).toHaveTextContent('dark vim');
    expect(screen.getByLabelText('two')).toHaveTextContent('dark vim');
    expect(theme()).toBe('lilt-dark');
    expect((await loadHook()).getSettings()).toMatchObject({
      theme: 'dark',
      vim: true,
    });

    await user.click(screen.getByRole('button', {name: 'System'}));
    expect(theme()).toBeUndefined();
  });

  it('follows a change made in another tab', async () => {
    const {Reader, defaultSettings} = await loadHook();
    render(<Reader name="one" />);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key,
          newValue: JSON.stringify({...defaultSettings, theme: 'light'}),
        }),
      );
    });
    expect(screen.getByLabelText('one')).toHaveTextContent('light plain');
    expect(theme()).toBe('lilt');
  });

  it('still applies a change that cannot be stored', async () => {
    const user = userEvent.setup();
    const {Reader, Writer} = await loadHook();
    render(
      <>
        <Reader name="one" />
        <Writer />
      </>,
    );
    const setItem = vi.fn(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.stubGlobal('localStorage', {setItem});
    await user.click(screen.getByRole('button', {name: 'Dark'}));
    expect(screen.getByLabelText('one')).toHaveTextContent('dark plain');
    expect(theme()).toBe('lilt-dark');
    expect(setItem).toHaveBeenCalled();
  });

  it.each(['broken', 'null', '[]', '{"v":2,"theme":"dark"}'])(
    'falls back to the defaults for %s',
    async raw => {
      localStorage.setItem(key, raw);
      const {getSettings, defaultSettings} = await loadHook();
      expect(getSettings()).toEqual(defaultSettings);
    },
  );

  it('keeps the valid parts of damaged settings', async () => {
    localStorage.setItem(
      key,
      JSON.stringify({
        v: 1,
        theme: 'purple',
        vim: true,
        overlays: {rhyme: false, stress: 'yes', other: true},
      }),
    );
    const {getSettings, defaultSettings} = await loadHook();
    expect(getSettings()).toEqual({
      ...defaultSettings,
      vim: true,
      overlays: {...defaultSettings.overlays, rhyme: false},
    });
  });
});

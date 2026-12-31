import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {BrowserRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {App} from './App';
import {renderWithProviders} from './test/utils';

vi.mock('./api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
  window.history.replaceState(null, '', '/');
});

describe('App routes', () => {
  it('renders the not-found page for an unknown path', () => {
    renderWithProviders(<App />, {route: '/no/such/page'});

    expect(
      screen.getByRole('heading', {name: 'Page not found'}),
    ).toBeInTheDocument();
  });

  it('links from the not-found page back to the editor', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, {route: '/missing'});

    await user.click(screen.getByRole('link', {name: 'Back to writing'}));

    expect(
      await screen.findByRole('textbox', {name: 'Lyrics'}),
    ).toBeInTheDocument();
  });

  it('has the new page ready when a view transition captures it', async () => {
    const user = userEvent.setup();
    let captured: string | null = null;
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      value: (update: () => void) => {
        update();
        captured = document.body.textContent;
        return {ready: Promise.resolve()};
      },
    });
    window.history.replaceState(null, '', '/missing');
    render(
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>,
    );

    await user.click(screen.getByRole('link', {name: 'Back to writing'}));

    expect(captured).toContain('Write');
  });
});

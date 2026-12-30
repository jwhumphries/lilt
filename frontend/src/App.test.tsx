import {screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {App} from './App';
import {renderWithProviders} from './test/utils';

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
      await screen.findByRole('heading', {name: 'Lilt'}),
    ).toBeInTheDocument();
  });
});

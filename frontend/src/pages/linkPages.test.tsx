import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';
import {accountApi, ann, noContent, offline, refuse} from '../test/accountApi';
import {renderAccount} from '../test/renderAccount';

const address = () => screen.getByLabelText('Address').textContent;
const verify = 'POST /api/auth/verify';
const confirm = 'POST /api/auth/reset/confirm';
const dead = 'this link has expired or was already used: ask for a new one';

describe('confirming an email', () => {
  const press = async () => {
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', {name: 'Confirm this email address'}),
    );
    return user;
  };

  it('waits for a press, with the token out of the address', async () => {
    const api = accountApi();
    api.on(verify, noContent);
    renderAccount('/verify?token=secret-1', {strict: true});

    await screen.findByText(/If it was not you, close this page/);
    await waitFor(() => expect(address()).toBe('/verify'));
    expect(api.bodies(verify)).toEqual([]);

    await press();
    expect(
      await screen.findByText('Your email address is confirmed.'),
    ).toBeInTheDocument();
    expect(api.bodies(verify)).toEqual([{token: 'secret-1'}]);
    expect(screen.getByRole('link', {name: 'Sign in'})).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('shows the change to whoever is signed in', async () => {
    const api = accountApi({user: {...ann, emailVerified: false}});
    api.on(verify, () => {
      api.state.user = ann;
      return noContent();
    });
    const client = renderAccount('/verify?token=t', {strict: true});
    await press();
    expect(
      await screen.findByRole('link', {name: 'Back to writing'}),
    ).toHaveAttribute('href', '/');
    expect(client.getQueryData(['me'])).toEqual(ann);
  });

  it.each([
    [400, dead, /expired or was already used/],
    [409, 'that email already has an account', /belongs to another account/],
  ])('ends at a %i and leads to Settings', async (status, message, text) => {
    accountApi({user: ann}).on(verify, refuse(status, message));
    renderAccount('/verify?token=t', {strict: true});
    await press();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Open Settings'})).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('can be tried again when offline', async () => {
    const api = accountApi();
    api.on(verify, offline);
    renderAccount('/verify?token=t', {strict: true});
    await press();
    expect(await screen.findByRole('alert')).toHaveTextContent(/be reached/);
    api.on(verify, noContent);
    await press();
    expect(await screen.findByText(/is confirmed/)).toBeInTheDocument();
    expect(api.bodies(verify)).toEqual([{token: 't'}, {token: 't'}]);
  });

  it('explains itself without a token', async () => {
    accountApi();
    renderAccount('/verify', {strict: true});
    expect(await screen.findByText(/needs the link/)).toBeInTheDocument();
  });
});

describe('choosing a new password', () => {
  async function choose(password: string) {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('New password'), password);
    await user.keyboard('{Enter}');
    return user;
  }

  it('sends the token only with the form', async () => {
    const api = accountApi({user: ann});
    api.on(confirm, () => {
      api.state.user = null;
      return noContent();
    });
    const client = renderAccount('/reset/confirm?token=secret-2', {
      strict: true,
    });
    await waitFor(() => expect(address()).toBe('/reset/confirm'));
    const user = await choose('short');
    expect(screen.getByLabelText('New password')).toHaveFocus();
    expect(api.bodies(confirm)).toEqual([]);

    await user.type(screen.getByLabelText('New password'), ' but longer');
    await user.keyboard('{Enter}');

    expect(
      await screen.findByText(/Your password is changed/),
    ).toBeInTheDocument();
    expect(api.bodies(confirm)).toEqual([
      {token: 'secret-2', password: 'short but longer'},
    ]);
    expect(client.getQueryData(['me'])).toBeNull();
  });

  it('offers a new link for a dead one', async () => {
    accountApi().on(confirm, refuse(400, dead));
    renderAccount('/reset/confirm?token=t', {strict: true});
    await choose('correct horse');
    expect(await screen.findByText(/already used/)).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Send a new link'})).toHaveAttribute(
      'href',
      '/reset',
    );
  });

  it('keeps the password after another failure', async () => {
    accountApi().on(
      confirm,
      refuse(429, 'too many tries: wait a few seconds, then try again'),
    );
    renderAccount('/reset/confirm?token=t', {strict: true});
    await choose('correct horse');
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many');
    expect(screen.getByLabelText('New password')).toHaveValue('correct horse');
  });
});

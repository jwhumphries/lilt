import {screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Passkey} from '../api/types';
import {
  accountApi,
  ann,
  badGateway,
  noContent,
  offline,
  refuse,
} from '../test/accountApi';
import {newClient, renderAccount} from '../test/renderAccount';
import {writeHeld} from '../storage/heldText';
import {jsonResponse} from '../test/utils';

const section = (name: string) => within(screen.getByRole('region', {name}));
const address = () => screen.getByLabelText('Address').textContent;
const dialog = () => within(screen.getByRole('dialog'));
const bob = {...ann, email: 'ann@lilt.test', emailVerified: false};
const phone: Passkey = {
  id: 7,
  createdAt: '2030-01-02T03:04:05Z',
  name: 'Phone',
  lastUsedAt: null,
};

const patch = 'PATCH /api/me';
const resend = 'POST /api/me/verify';
const setPassword = 'PUT /api/me/password';
const dropPassword = 'DELETE /api/me/password';
const logout = 'POST /api/auth/logout';
const deleteMe = 'DELETE /api/me';

async function open(options: Parameters<typeof accountApi>[0] = {}) {
  const api = accountApi({user: ann, ...options});
  const client = newClient();
  client.setQueryData(['documents'], []);
  renderAccount('/settings', {client});
  await screen.findByRole('region', {name: 'Passkeys'});
  return {api, client, user: userEvent.setup()};
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('PublicKeyCredential', vi.fn());
});

describe('opening Settings', () => {
  it('sends whoever is signed out to sign in', async () => {
    accountApi();
    renderAccount('/settings');
    await waitFor(() => expect(address()).toBe('/login'));
  });

  it('says when it cannot load, and tries again', async () => {
    const api = accountApi({user: ann});
    api.on('GET /api/me', badGateway);
    renderAccount('/settings');
    const again = await screen.findByRole('button', {name: 'Try again'});
    api.on('GET /api/me', () => jsonResponse(ann));
    await userEvent.setup().click(again);
    expect(await screen.findByLabelText('Your name')).toHaveValue('Ann');
  });

  it('does not mind a linked account', async () => {
    const identity = {
      id: 3,
      createdAt: phone.createdAt,
      provider: 'google',
      email: ann.email,
    };
    await open({logins: {identities: [identity]}});
    expect(screen.queryByText(/google/i)).not.toBeInTheDocument();
  });

  it('leaves for the sign-in page when the session has ended', async () => {
    const {api, user} = await open();
    api.on(patch, refuse(401, 'sign in'));
    await user.click(screen.getByRole('button', {name: 'Save name'}));
    await waitFor(() => expect(address()).toBe('/login'));
  });
});

describe('name', () => {
  it('sends only the name', async () => {
    const {api, client, user} = await open();
    const changed = {...ann, displayName: 'Ann B'};
    api.on(patch, () => jsonResponse(changed));
    await user.type(screen.getByLabelText('Your name'), ' B{Enter}');
    expect(await screen.findByText('Your name is saved.')).toBeInTheDocument();
    expect(api.bodies(patch)).toEqual([{displayName: 'Ann B'}]);
    expect(client.getQueryData(['me'])).toEqual(changed);
  });

  it('needs one', async () => {
    const {user} = await open();
    await user.clear(screen.getByLabelText('Your name'));
    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Your name')).toHaveFocus();
    expect(screen.getByLabelText('Your name')).toHaveAccessibleDescription(
      'Type a name.',
    );
  });
});

describe('email', () => {
  async function change(user: ReturnType<typeof userEvent.setup>, to: string) {
    await user.clear(screen.getByLabelText('Your email'));
    await user.type(screen.getByLabelText('Your email'), `${to}{Enter}`);
  }

  it('does not send the current address, which would cancel a change', async () => {
    const {api, user} = await open();
    await change(user, ' ANN@lilt.test ');
    expect(screen.getByLabelText('Your email')).toHaveAccessibleDescription(
      /your address already/,
    );
    expect(api.bodies(patch)).toEqual([]);
  });

  it('says that a new one waits for its link, until a password cancels it', async () => {
    const {api, user} = await open();
    api.on(patch, () => jsonResponse(ann));
    api.on(setPassword, noContent);
    await change(user, 'new@lilt.test');
    expect(
      await screen.findByText(
        'We sent a link to new@lilt.test. Your email stays ann@lilt.test until you open it.',
      ),
    ).toBeInTheDocument();
    expect(api.bodies(patch)).toEqual([{email: 'new@lilt.test'}]);
    expect(screen.getByLabelText('Your email')).toHaveValue('ann@lilt.test');

    await user.type(screen.getByLabelText('Current password'), 'old');
    await user.type(
      screen.getByLabelText('New password'),
      'correct horse{Enter}',
    );
    expect(
      await screen.findByText(/change of your email is cancelled/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/We sent a link/)).not.toBeInTheDocument();
    expect(screen.queryByText('Your email is changed.')).toBeNull();
  });

  it('changes at once without mail', async () => {
    const {api, user} = await open({features: {email: false}});
    api.on(patch, () =>
      jsonResponse({...ann, email: 'new@lilt.test', emailVerified: false}),
    );
    await change(user, 'new@lilt.test');
    expect(
      await screen.findByText('Your email is changed.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Confirm your email.')).not.toBeInTheDocument();
  });

  it.each([
    [409, 'that email already has an account', /belongs to another account/],
    [422, 'enter an email address like name@example.com', /Enter an email/],
  ])(
    'ties a %i to the field and keeps the text',
    async (status, says, text) => {
      const {api, user} = await open();
      api.on(patch, refuse(status, says));
      await change(user, 'new@lilt.test');
      await waitFor(() =>
        expect(screen.getByLabelText('Your email')).toHaveAccessibleDescription(
          text,
        ),
      );
      expect(screen.getByLabelText('Your email')).toHaveValue('new@lilt.test');
    },
  );

  it('sends the link again', async () => {
    const {api, user} = await open({user: bob});
    const again = screen.getByRole('button', {name: 'Send the link again'});
    api.on(
      resend,
      refuse(503, 'could not send the email: try again in a minute'),
    );
    await user.click(again);
    expect(
      await screen.findByText(
        'Could not send the email: try again in a minute.',
      ),
    ).toBeInTheDocument();
    api.on(resend, noContent);
    await user.click(again);
    expect(await screen.findByText(/^Sent\./)).toBeInTheDocument();
  });

  it('stops asking once the address is confirmed elsewhere', async () => {
    const {api, user} = await open({user: bob});
    api.on(resend, refuse(409, 'your email is already confirmed'));
    api.state.user = ann;
    await user.click(screen.getByRole('button', {name: 'Send the link again'}));
    await waitFor(() =>
      expect(screen.queryByText('Confirm your email.')).not.toBeInTheDocument(),
    );
  });
});

describe('password', () => {
  it('changes with the current one', async () => {
    const {api, user} = await open();
    api.on(setPassword, refuse(403, 'your current password is wrong'));
    const current = screen.getByLabelText('Current password');
    const next = screen.getByLabelText('New password');
    expect(current).toHaveAttribute('autocomplete', 'current-password');
    expect(next).toHaveAttribute('autocomplete', 'new-password');

    await user.type(next, 'correct horse{Enter}');
    expect(current).toHaveFocus();
    await user.type(current, 'wrong{Enter}');
    await waitFor(() =>
      expect(current).toHaveAccessibleDescription(/not your current password/),
    );
    expect(next).toHaveValue('correct horse');

    api.on(setPassword, noContent);
    await user.keyboard('{Enter}');
    expect(
      await screen.findByText(
        'Your password is saved. You are signed out everywhere else.',
      ),
    ).toBeInTheDocument();
    expect(current).toHaveValue('');
    expect(api.bodies(setPassword)).toContainEqual({
      current: 'wrong',
      password: 'correct horse',
    });
  });

  it('is set without a current one', async () => {
    const {api, user} = await open({
      logins: {hasPassword: false, passkeys: [phone]},
    });
    api.on(setPassword, noContent);
    expect(screen.queryByLabelText('Current password')).toBeNull();
    await user.type(
      screen.getByLabelText('New password'),
      'correct horse{Enter}',
    );
    await screen.findByText(/Your password is saved/);
    expect(api.bodies(setPassword)).toEqual([{password: 'correct horse'}]);
  });

  it('explains why the only way in stays', async () => {
    const {api, user} = await open();
    api.on(dropPassword, refuse(409, 'this is your only way to sign in'));
    await user.click(screen.getByRole('button', {name: 'Remove password'}));
    await user.click(dialog().getByRole('button', {name: 'Remove'}));
    expect(await section('Password').findByRole('alert')).toHaveTextContent(
      'Add a passkey first',
    );
  });

  it('can be removed', async () => {
    const {api, user} = await open({logins: {passkeys: [phone]}});
    api.on(dropPassword, () => {
      api.state.logins.hasPassword = false;
      return noContent();
    });
    await user.click(screen.getByRole('button', {name: 'Remove password'}));
    await user.click(dialog().getByRole('button', {name: 'Remove'}));
    expect(
      await screen.findByText('Your password is removed.'),
    ).toBeInTheDocument();
    expect(await screen.findByText(/You have no password/)).toBeInTheDocument();
  });
});

describe('passkeys', () => {
  function authenticator(create: () => Promise<unknown>) {
    Object.defineProperty(navigator, 'credentials', {
      configurable: true,
      value: {create: vi.fn(create)},
    });
  }

  async function add(name = 'Laptop') {
    const {api, user} = await open({logins: {passkeys: [phone]}});
    api.on('POST /api/me/passkeys/begin', () =>
      jsonResponse({
        token: 't',
        publicKey: {challenge: 'AQID', user: {id: 'AQID'}},
      }),
    );
    await user.type(
      screen.getByLabelText('Name for a new passkey'),
      `${name}{Enter}`,
    );
    return {api, user};
  }

  it('are listed with their last use', async () => {
    const used = {
      ...phone,
      id: 8,
      name: 'Key',
      lastUsedAt: new Date().toISOString(),
    };
    await open({logins: {passkeys: [phone, used]}});
    const rows = within(screen.getByRole('list', {name: 'Passkeys'}))
      .getAllByRole('listitem')
      .map(row => row.textContent);
    expect(rows[0]).toContain('PhoneNever used');
    expect(rows[1]).toContain('KeyLast used: Just now');
  });

  it('says when this device has one already', async () => {
    authenticator(() =>
      Promise.reject(new DOMException('there', 'InvalidStateError')),
    );
    await add();
    expect(
      await screen.findByText(/This device already has a passkey/),
    ).toBeInTheDocument();
  });

  it('says nothing when the prompt is closed, and keeps the name', async () => {
    authenticator(() =>
      Promise.reject(new DOMException('closed', 'NotAllowedError')),
    );
    await add();
    await waitFor(() =>
      expect(navigator.credentials.create).toHaveBeenCalled(),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', {name: 'Add a passkey'}),
      ).toHaveAttribute('aria-disabled', 'false'),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name for a new passkey')).toHaveValue(
      'Laptop',
    );
  });

  it('have names of at most 100 characters', async () => {
    const {api} = await add('🎵'.repeat(101));
    expect(
      screen.getByLabelText('Name for a new passkey'),
    ).toHaveAccessibleDescription(/at most 100/);
    expect(api.bodies('POST /api/me/passkeys/begin')).toEqual([]);
  });

  it('can be renamed', async () => {
    const {api, user} = await open({logins: {passkeys: [phone]}});
    const request = 'PATCH /api/me/passkeys/7';
    api.on(request, offline);
    await user.click(screen.getByRole('button', {name: 'Rename Phone'}));
    await user.clear(dialog().getByLabelText('Name'));
    await user.keyboard('Old phone{Enter}');
    expect(await dialog().findByRole('alert')).toHaveTextContent(/be reached/);

    api.on(request, () => {
      api.state.logins.passkeys = [{...phone, name: 'Old phone'}];
      return jsonResponse(phone);
    });
    await user.keyboard('{Enter}');
    expect(
      await screen.findByRole('button', {name: 'Rename Old phone'}),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.bodies(request).at(-1)).toEqual({name: 'Old phone'});
  });

  it('can be removed, except the only way in', async () => {
    const {api, user} = await open({
      logins: {hasPassword: false, passkeys: [phone]},
    });
    const request = 'DELETE /api/me/passkeys/7';
    api.on(request, refuse(409, 'this is your only way to sign in'));
    const remove = async () => {
      await user.click(screen.getByRole('button', {name: 'Remove Phone'}));
      await user.click(dialog().getByRole('button', {name: 'Remove'}));
    };
    await remove();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Set a password or add another passkey first.',
    );

    api.on(request, () => {
      api.state.logins.passkeys = [];
      return noContent();
    });
    await remove();
    expect(await screen.findByText('“Phone” is removed.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

function hold(userId: number) {
  writeHeld('lilt:doc:4', {
    userId,
    title: 'Unsaved',
    content: '',
    scratchpad: '',
    revision: 1,
    grewFrom: [],
  });
}

describe('signing out', () => {
  const press = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', {name: 'Sign out'}));

  it('clears what was loaded', async () => {
    const {api, client, user} = await open();
    api.on(logout, noContent);
    await press(user);
    await waitFor(() => expect(address()).toBe('/login'));
    expect(client.getQueryData(['me'])).toBeNull();
    expect(client.getQueryData(['documents'])).toBeUndefined();
    await waitFor(() =>
      expect(client.getQueryData(['logins'])).toBeUndefined(),
    );
  });

  it('asks first when text has not reached the server', async () => {
    hold(ann.id);
    const {api, user} = await open();
    api.on(logout, noContent);
    await press(user);
    expect(api.bodies(logout)).toEqual([]);
    await screen.findByRole('dialog');
    await user.click(dialog().getByRole('button', {name: 'Stay signed in'}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(address()).toBe('/settings');

    await press(user);
    await screen.findByRole('dialog');
    await user.click(dialog().getByRole('button', {name: 'Sign out'}));
    await waitFor(() => expect(address()).toBe('/login'));
    expect(localStorage.getItem('lilt:doc:4')).not.toBeNull();
  });

  it('does not ask about somebody else’s text', async () => {
    hold(99);
    const {api, user} = await open();
    api.on(logout, noContent);
    await press(user);
    await waitFor(() => expect(address()).toBe('/login'));
  });

  it('says that you are still signed in when it fails', async () => {
    const {api, user} = await open();
    api.on(logout, offline);
    await press(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /You are still signed in/,
    );
  });
});

describe('deleting the account', () => {
  it('needs the email, then forgets everything', async () => {
    hold(ann.id);
    localStorage.setItem('lilt:draft', 'the draft');
    const {api, client, user} = await open();
    api.on(deleteMe, noContent);
    await user.click(screen.getByRole('button', {name: 'Delete account'}));
    expect(dialog().getByText(/every document in it/)).toBeInTheDocument();
    const input = dialog().getByLabelText('Type ann@lilt.test to confirm');
    expect(input).toHaveFocus();

    await user.type(input, 'ann{Enter}');
    expect(input).toHaveAccessibleDescription(/Type ann@lilt.test/);
    expect(api.bodies(deleteMe)).toEqual([]);

    await user.type(input, '@lilt.test{Enter}');
    expect(
      await screen.findByText('Your account and its documents are deleted.'),
    ).toBeInTheDocument();
    expect(api.bodies(deleteMe)).toEqual([{confirm: 'ann@lilt.test'}]);
    expect(client.getQueryData(['me'])).toBeNull();
    expect(client.getQueryData(['documents'])).toBeUndefined();
    expect(localStorage.getItem('lilt:doc:4')).toBeNull();
    expect(localStorage.getItem('lilt:draft')).toBe('the draft');
    expect(address()).toBe('/settings');
  });
});

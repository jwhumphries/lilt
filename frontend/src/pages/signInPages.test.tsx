import {screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {
  accountApi,
  ann,
  badGateway,
  noContent,
  offline,
  refuse,
} from '../test/accountApi';
import {newClient, renderAccount} from '../test/renderAccount';
import {jsonResponse} from '../test/utils';

const field = (name: string) => screen.getByLabelText(name);
const button = (name: string) => screen.getByRole('button', {name});
const address = () => screen.getByLabelText('Address').textContent;
const forever = () => new Promise<Response>(() => {});

const login = 'POST /api/auth/login';
const signup = 'POST /api/auth/signup';
const reset = 'POST /api/auth/reset';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('PublicKeyCredential', vi.fn());
});

describe('signing in', () => {
  async function fillIn(email = 'ann@lilt.test', password = 'correct horse') {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), email);
    if (password) await user.type(field('Password'), password);
    return user;
  }

  it('sends what was typed on Enter and goes on to write', async () => {
    const api = accountApi();
    api.on(login, () => jsonResponse(ann));
    const client = renderAccount('/login');
    const user = await fillIn();
    expect(field('Email')).toHaveAttribute('autocomplete', 'username');
    expect(field('Password')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );

    await user.keyboard('{Enter}');

    await waitFor(() => expect(address()).toBe('/'));
    expect(api.bodies(login)).toEqual([
      {email: 'ann@lilt.test', password: 'correct horse'},
    ]);
    expect(client.getQueryData(['me'])).toEqual(ann);
  });

  it('forgets what the last user had, and keeps the browser draft', async () => {
    localStorage.setItem('lilt:draft', 'the draft');
    const api = accountApi();
    api.on(login, () => jsonResponse(ann));
    const client = newClient();
    client.setQueryData(['documents'], [{id: 5, title: 'Not Ann’s'}]);
    client.setQueryData(['logins'], {});
    renderAccount('/login', {client});
    const user = await fillIn();

    await user.click(button('Sign in'));

    await waitFor(() => expect(address()).toBe('/'));
    expect(client.getQueryData(['documents'])).toBeUndefined();
    expect(client.getQueryData(['logins'])).toBeUndefined();
    expect(localStorage.getItem('lilt:draft')).toBe('the draft');
  });

  it('starts in the first field and stops at the first problem', async () => {
    const api = accountApi();
    renderAccount('/login');
    const user = await fillIn('ann', '');

    await user.click(button('Sign in'));
    expect(field('Email')).toHaveFocus();
    expect(field('Email')).toHaveAccessibleDescription(
      'Type an email address like name@example.com.',
    );

    await user.type(field('Email'), '@lilt.test{Enter}');
    expect(field('Password')).toHaveFocus();
    expect(field('Password')).toHaveAccessibleDescription(
      'Type your password.',
    );
    expect(api.bodies(login)).toEqual([]);
  });

  it('keeps what was typed when it is wrong', async () => {
    const api = accountApi();
    api.on(login, refuse(401, 'wrong email or password'));
    renderAccount('/login');
    const user = await fillIn();

    await user.click(button('Sign in'));

    await screen.findByText(/Wrong email or password/);
    expect(field('Password')).toHaveFocus();
    expect(field('Password')).toHaveValue('correct horse');
    expect(field('Email')).toHaveValue('ann@lilt.test');
    expect(address()).toBe('/login');
  });

  it.each([
    [
      'too many tries',
      refuse(429, 'too many tries: wait a few seconds, then try again'),
      'Too many tries: wait a few seconds, then try again.',
    ],
    ['no connection', offline, /could not be reached. Check your connection/],
    ['a proxy error', badGateway, /server had a problem/],
    ['a server error', refuse(500, 'Internal Server Error'), /had a problem/],
  ])('says what to do after %s', async (_, answer, text) => {
    const api = accountApi();
    api.on(login, answer);
    renderAccount('/login');
    const user = await fillIn();

    await user.click(button('Sign in'));

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(field('Password')).toHaveValue('correct horse');
    api.on(login, () => jsonResponse(ann));
    await user.click(button('Sign in'));
    await waitFor(() => expect(address()).toBe('/'));
  });

  it('sends once, however often it is pressed', async () => {
    const api = accountApi();
    api.on(login, forever);
    renderAccount('/login');
    const user = await fillIn();

    await user.dblClick(button('Sign in'));
    await user.type(field('Password'), '{Enter}');

    expect(button('Sign in')).toHaveAttribute('aria-disabled', 'true');
    expect(api.bodies(login)).toHaveLength(1);
  });

  it('sends whoever is signed in on, without showing the form', async () => {
    accountApi({user: ann});
    renderAccount('/login');
    await waitFor(() => expect(address()).toBe('/'));
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('shows the form when it cannot know who is signed in', async () => {
    accountApi().on('GET /api/me', offline);
    renderAccount('/login');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });

  it('says nothing when the passkey prompt is closed', async () => {
    const api = accountApi();
    api.on('POST /api/auth/passkey/begin', () =>
      jsonResponse({token: 't', publicKey: {challenge: 'AQID'}}),
    );
    const get = vi
      .fn()
      .mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    Object.defineProperty(navigator, 'credentials', {
      configurable: true,
      value: {get},
    });
    renderAccount('/login');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', {name: /passkey/}));

    await waitFor(() => expect(get).toHaveBeenCalled());
    await waitFor(() =>
      expect(button('Use a passkey')).toHaveAttribute('aria-disabled', 'false'),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says when a passkey is refused', async () => {
    accountApi().on(
      'POST /api/auth/passkey/begin',
      refuse(429, 'too many tries: wait a few seconds, then try again'),
    );
    renderAccount('/login');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', {name: /passkey/}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many tries',
    );
  });
});

describe('what the server allows', () => {
  const signupLink = () => screen.queryByRole('link', {name: /Make an/});
  const resetLink = () => screen.queryByRole('link', {name: /Forgot/});

  it('links to sign-up and reset', async () => {
    accountApi();
    renderAccount('/login');
    expect(await screen.findByRole('link', {name: /Make an/})).toHaveAttribute(
      'href',
      '/signup',
    );
    expect(resetLink()).toHaveAttribute('href', '/reset');
  });

  it('hides sign-up while accounts are closed', async () => {
    accountApi({features: {signups: false}});
    renderAccount('/login');
    await screen.findByRole('link', {name: /Forgot/});
    expect(signupLink()).not.toBeInTheDocument();
  });

  it('hides reset without mail', async () => {
    accountApi({features: {email: false}});
    renderAccount('/login');
    await screen.findByRole('link', {name: /Make an/});
    expect(resetLink()).not.toBeInTheDocument();
  });

  it('shows neither before it knows', async () => {
    accountApi().on('GET /api/features', forever);
    renderAccount('/login');
    await screen.findByLabelText('Email');
    expect(signupLink()).not.toBeInTheDocument();
    expect(resetLink()).not.toBeInTheDocument();
  });

  it('says on the pages themselves what is off', async () => {
    accountApi({features: {signups: false}});
    renderAccount('/signup');
    expect(
      await screen.findByText(/New accounts are closed for now/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it('says that reset is off', async () => {
    accountApi({features: {email: false}});
    renderAccount('/reset');
    expect(await screen.findByText(/cannot send email/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });

  it.each(['/signup', '/reset'])(
    'claims nothing on %s when it cannot ask, and asks again',
    async route => {
      const api = accountApi();
      api.on('GET /api/features', offline);
      renderAccount(route);
      const again = await screen.findByRole('button', {name: 'Try again'});
      expect(screen.queryByText(/closed|cannot send/)).not.toBeInTheDocument();

      api.on('GET /api/features', () =>
        jsonResponse({email: true, signups: true}),
      );
      await userEvent.setup().click(again);
      expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    },
  );
});

describe('signing up', () => {
  async function fillIn(password = 'correct horse') {
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Name'), 'Ann');
    await user.type(field('Email'), 'ann@lilt.test');
    await user.type(field('Password'), password);
    return user;
  }

  it('makes the account and goes on to write', async () => {
    const api = accountApi();
    api.on(signup, () => jsonResponse(ann, 201));
    const client = renderAccount('/signup');
    const user = await fillIn();
    for (const [name, value] of [
      ['Name', 'name'],
      ['Email', 'email'],
      ['Password', 'new-password'],
    ] as const) {
      expect(field(name)).toHaveAttribute('autocomplete', value);
    }

    await user.keyboard('{Enter}');

    await waitFor(() => expect(address()).toBe('/'));
    expect(client.getQueryData(['me'])).toEqual(ann);
    expect(api.bodies(signup)).toEqual([
      {displayName: 'Ann', email: 'ann@lilt.test', password: 'correct horse'},
    ]);
  });

  it('counts the password as the server does', async () => {
    const api = accountApi();
    api.on(signup, forever);
    renderAccount('/signup');
    // Seven characters, though JavaScript's length is 14.
    const user = await fillIn('🎵🎵🎵🎵🎵🎵🎵');

    await user.click(button('Make an account'));
    expect(field('Password')).toHaveFocus();
    expect(field('Password')).toHaveAccessibleDescription(/at least 8/);
    expect(api.bodies(signup)).toHaveLength(0);

    await user.type(field('Password'), '🎵{Enter}');
    expect(api.bodies(signup)).toHaveLength(1);
  });

  it.each([
    [409, 'that email already has an account', /already has an account/],
    [422, 'enter an email address like name@example.com', /Enter an email/],
  ])('ties a %i to the email', async (status, message, text) => {
    accountApi().on(signup, refuse(status, message));
    renderAccount('/signup');
    const user = await fillIn();

    await user.click(button('Make an account'));

    await waitFor(() => expect(field('Email')).toHaveFocus());
    expect(field('Email')).toHaveAccessibleDescription(text);
    expect(field('Password')).toHaveValue('correct horse');
  });

  it('says so when accounts closed in the meantime', async () => {
    accountApi().on(signup, refuse(403, 'new accounts are closed for now'));
    renderAccount('/signup');
    const user = await fillIn();
    await user.click(button('Make an account'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'New accounts are closed for now.',
    );
  });
});

describe('asking for a reset', () => {
  it('never says whether the address has an account', async () => {
    const api = accountApi();
    api.on(reset, noContent);
    renderAccount('/reset');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ann@lilt.test');
    await user.keyboard('{Enter}');

    expect(
      await screen.findByText(/If ann@lilt.test has an account/),
    ).toBeInTheDocument();
    expect(api.bodies(reset)).toEqual([{email: 'ann@lilt.test'}]);
    expect(button('Send it again')).toBeInTheDocument();
  });
});

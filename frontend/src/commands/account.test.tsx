import {fireEvent, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {App} from '../App';
import {FakeServer} from '../test/fakeServer';
import {renderWithProviders} from '../test/utils';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

let server: FakeServer;
// A document left unsaved by one test goes on saving in the next.
let userId = 1000;

const accountCommands = ['Sign in', 'Sign up', 'Settings', 'Admin', 'Sign out'];
const user = userEvent.setup();
const title = () => screen.findByRole('textbox', {name: 'Title'});
const signInPage = () => screen.findByRole('heading', {name: 'Sign in'});

async function openPalette() {
  await user.click(screen.getByRole('button', {name: 'Commands'}));
  const titles = screen.getAllByRole('option').map(o => o.textContent);
  return titles.filter(title => accountCommands.includes(title));
}

async function run(command: string) {
  await openPalette();
  await user.click(screen.getByRole('option', {name: command}));
}

/** Waits for the commands, which are fixed while the palette is open. */
async function offers(expected: string[]) {
  await waitFor(async () => {
    const offered = await openPalette();
    fireEvent(screen.getByRole('dialog'), new Event('cancel'));
    expect(offered).toEqual(expected);
  });
  return expected;
}

async function openAndType(text: string) {
  server.add({title: 'Porch'});
  renderWithProviders(<App />, {route: '/documents/1'});
  fireEvent.change(await title(), {target: {value: text}});
}

async function signIn() {
  await user.type(await screen.findByLabelText('Email'), 'ben@lilt.test');
  await user.type(screen.getByLabelText('Password'), 'correct horse{Enter}');
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  server = new FakeServer();
  userId += 1;
  server.user = {id: userId};
});

describe('signed out', () => {
  beforeEach(() => {
    server.user = null;
  });

  it('leads to signing in and up', async () => {
    renderWithProviders(<App />);
    await offers(['Sign in', 'Sign up']);
    await run('Sign in');
    expect(await signInPage()).toBeInTheDocument();
  });

  it('has a button for signing in, and none for documents', async () => {
    renderWithProviders(<App />);
    const signIn = await screen.findByRole('button', {name: 'Sign in'});
    expect(screen.queryByRole('button', {name: 'Documents'})).toBeNull();
    await user.click(signIn);
    expect(await signInPage()).toBeInTheDocument();
  });

  it('does not offer sign-up while it is closed', async () => {
    const answer = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation((path, init) =>
      path === '/api/features'
        ? Promise.resolve(new Response('{"email":true,"signups":false}'))
        : answer(path, init),
    );
    renderWithProviders(<App />);
    expect(await offers(['Sign in'])).not.toContain('Sign up');
  });

  it('has one Sign in when a save finds the session ended', async () => {
    server.user = {id: userId};
    await openAndType('Porch light');
    server.user = null;
    await run('Save now');
    expect(await screen.findByText(/You were signed out/)).toBeInTheDocument();
    await offers(['Sign in']);
  });
});

describe('signed in', () => {
  it('has a button for documents, and none for signing in', async () => {
    server.add({title: 'Porch'});
    renderWithProviders(<App />, {route: '/documents/1'});
    const documents = await screen.findByRole('button', {name: 'Documents'});
    expect(screen.queryByRole('button', {name: 'Sign in'})).toBeNull();
    await user.click(documents);
    expect(
      await screen.findByRole('heading', {name: 'Documents'}),
    ).toBeInTheDocument();
  });
});

describe('the admin page', () => {
  it('is offered to the admin', async () => {
    server.user = {id: userId, admin: true};
    server.add({title: 'Porch'});
    renderWithProviders(<App />, {route: '/documents/1'});
    await title();
    expect(await offers(['Settings', 'Admin', 'Sign out'])).toHaveLength(3);
  });
});

describe('a new document', () => {
  it('says why there is none', async () => {
    server.add({title: 'Porch'});
    renderWithProviders(<App />, {route: '/documents/1'});
    await title();
    const message = 'you have reached 1,000 documents: delete some to add more';
    server.next({status: 422, message});
    await run('New document');
    expect(
      await screen.findByText(
        'A new document could not be made. You have reached 1,000 documents: delete some to add more.',
      ),
    ).toBeInTheDocument();
  });
});

describe('the corner', () => {
  it('is empty in zen', async () => {
    server.user = null;
    renderWithProviders(<App />);
    await screen.findByRole('button', {name: 'Sign in'});
    await run('Hide everything (zen)');
    expect(screen.queryByRole('button', {name: 'Sign in'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Leave zen'}));
    expect(screen.getByRole('button', {name: 'Sign in'})).toBeInTheDocument();
  });
});

describe('signing out', () => {
  it('saves what was just typed and leaves for the sign-in page', async () => {
    await openAndType('Porch light');
    await offers(['Settings', 'Sign out']);
    await run('Sign out');
    expect(await signInPage()).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Porch light')).toBeNull();
    expect(server.titles).toEqual(['Porch light']);
  });

  it('asks when text cannot be saved, and gives it to nobody else', async () => {
    await openAndType('Unsaved');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const put = {status: 503, message: 'busy'};
    server.next(put);
    await run('Sign out');
    await user.click(await screen.findByRole('button', {name: 'Sign out'}));
    await signInPage();
    expect(localStorage.getItem('lilt:doc:1')).toContain('Unsaved');

    server.signsIn = {id: userId + 500};
    server.documents.clear();
    await signIn();
    expect(await screen.findByText(/No documents yet/)).toBeInTheDocument();
    expect(localStorage.getItem('lilt:doc:1')).toContain('Unsaved');
    expect(screen.queryByText(/Unsaved/)).toBeNull();
  });

  it('gives unsaved text back to its writer', async () => {
    await openAndType('Unsaved');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    server.next({status: 503, message: 'busy'});
    await run('Sign out');
    await user.click(await screen.findByRole('button', {name: 'Sign out'}));
    await signInPage();
    server.signsIn = {id: userId};
    await signIn();
    await waitFor(async () => expect(await title()).toHaveValue('Unsaved'));
    await waitFor(() => expect(server.titles).toEqual(['Unsaved']));
  });

  it('says so when it fails, and stays', async () => {
    await openAndType('Porch');
    server.down = true;
    await run('Sign out');
    expect(
      await screen.findByText(/You are still signed in/),
    ).toBeInTheDocument();
    expect(await title()).toHaveValue('Porch');
  });
});

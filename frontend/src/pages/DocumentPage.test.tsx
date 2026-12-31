import {act, fireEvent, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {StrictMode} from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {App} from '../App';
import {FakeServer} from '../test/fakeServer';
import {renderWithProviders} from '../test/utils';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

let server: FakeServer;
// A document left unsaved by one test goes on saving in the next.
let userId = 0;

const title = () => screen.findByRole('textbox', {name: 'Title'});
const lyrics = () => screen.getByRole('textbox', {name: 'Lyrics'});
const bar = () => screen.getByRole('status');

function open(route: string) {
  return renderWithProviders(<App />, {route});
}

function writeDraft(content: string, heading = '') {
  const text = {title: heading, content, scratchpad: ''};
  localStorage.setItem(
    'lilt:draft',
    JSON.stringify({v: 1, ...text, updatedAt: 'x'}),
  );
}

async function run(command: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', {name: 'Commands'}));
  await user.click(screen.getByRole('option', {name: command}));
}

beforeEach(() => {
  localStorage.clear();
  server = new FakeServer();
  userId += 1;
  server.user = {id: userId};
});

describe('/documents/:id', () => {
  it('opens the document and saves a change to it', async () => {
    server.add({title: 'Porch', content: 'one'});
    open('/documents/1');
    const input = await title();
    expect(input).toHaveValue('Porch');
    expect(lyrics()).toHaveFocus();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    fireEvent.change(input, {target: {value: 'Porch light'}});
    expect(screen.getByText('Saving')).toBeInTheDocument();
    await run('Save now');
    await waitFor(() => expect(server.titles).toEqual(['Porch light']));
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('sends someone signed out to sign in', async () => {
    server.user = null;
    open('/documents/1');
    expect(
      await screen.findByRole('heading', {name: 'Sign in'}),
    ).toBeInTheDocument();
  });

  it('keeps the page of someone signed out while writing', async () => {
    server.add({title: 'Porch'});
    open('/documents/1');
    fireEvent.change(await title(), {target: {value: 'Porch light'}});
    server.user = null;
    await run('Save now');
    await waitFor(() => expect(bar()).toHaveTextContent(/signed out/));
    expect(await title()).toHaveValue('Porch light');
    expect(screen.getByRole('button', {name: 'Sign in'})).toBeVisible();
  });

  it.each(['/documents/7', '/documents/x'])(
    'says that %s does not exist',
    async route => {
      open(route);
      expect(await screen.findByText('Document not found')).toBeVisible();
      expect(
        screen.getByRole('link', {name: 'Go to your documents'}),
      ).toHaveAttribute('href', '/documents');
    },
  );

  it('offers the unsaved text of a document that is gone', async () => {
    const text = {title: 'Porch', content: 'one', scratchpad: ''};
    const held = {v: 1, userId, revision: 1, grewFrom: [], ...text};
    localStorage.setItem('lilt:doc:7', JSON.stringify(held));
    open('/documents/7');
    const save = await screen.findByRole('button', {name: /Save that text/});
    await userEvent.setup().click(save);
    expect(await title()).toHaveValue('Porch');
    expect(localStorage.getItem('lilt:doc:7')).toBeNull();
  });

  it('settles a conflict from the bar and from the palette', async () => {
    server.add({title: 'Porch'});
    open('/documents/1');
    fireEvent.change(await title(), {target: {value: 'Mine'}});
    server.change(1, {title: 'Theirs'});
    await run('Save now');
    expect(
      await screen.findByRole('button', {name: 'Keep mine'}),
    ).toBeVisible();
    await run('Load the other version');
    await waitFor(async () => expect(await title()).toHaveValue('Theirs'));
    expect(server.titles).toEqual(['Theirs', 'Mine (other copy)']);
    expect(screen.queryByRole('button', {name: 'Keep mine'})).toBeNull();
  });

  it('starts a new document, with the old one saved', async () => {
    server.add({title: 'Porch'});
    open('/documents/1');
    fireEvent.change(await title(), {target: {value: 'Porch light'}});
    await run('New document');
    await waitFor(async () => expect(await title()).toHaveValue(''));
    await waitFor(() => expect(server.titles).toEqual(['Porch light', '']));
  });

  it('has no Start over', async () => {
    server.add();
    open('/documents/1');
    await title();
    await userEvent
      .setup()
      .click(screen.getByRole('button', {name: 'Commands'}));
    expect(screen.queryByRole('option', {name: 'Start over'})).toBeNull();
    expect(screen.getByRole('option', {name: 'Documents'})).toBeVisible();
  });
});

describe('/', () => {
  it('stays on the draft while the server is unreachable', async () => {
    server.down = true;
    writeDraft('', 'My draft');
    open('/');
    expect(await title()).toHaveValue('My draft');
    await act(() => new Promise(resolve => setTimeout(resolve, 50)));
    expect(await title()).toHaveValue('My draft');
  });

  it('opens the last document, or else the newest', async () => {
    server.add({title: 'First'});
    server.add({title: 'Second'});
    const {unmount} = open('/');
    await waitFor(async () => expect(await title()).toHaveValue('Second'));
    unmount();
    localStorage.setItem('lilt:last', JSON.stringify({userId, id: 1}));
    open('/');
    await waitFor(async () => expect(await title()).toHaveValue('First'));
  });

  it('makes one document of the draft and opens it', async () => {
    server.add({title: 'Older'});
    writeDraft('one', 'My draft');
    renderWithProviders(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    await screen.findByText('Saved');
    expect(await title()).toHaveValue('My draft');
    expect(server.titles).toEqual(['Older', 'My draft']);
    expect(localStorage.getItem('lilt:draft')).toBeNull();
  });

  it('carries over what is typed meanwhile, and the cursor', async () => {
    writeDraft('one', 'My draft');
    let answer = () => {};
    server.next(
      Promise.resolve(),
      new Promise<void>(resolve => (answer = resolve)),
    );
    open('/');
    const input = await title();
    input.focus();
    await waitFor(() => expect(server.sent('POST')).toHaveLength(1));
    fireEvent.change(input, {target: {value: 'My drafted'}});
    answer();
    await screen.findByText(/Saved|Saving/);
    expect(await title()).toHaveValue('My drafted');
    expect(await title()).toHaveFocus();
    await waitFor(() => expect(server.titles).toEqual(['My drafted']));
  });

  it('keeps a draft that is refused, and says why', async () => {
    writeDraft('one', 'My draft');
    const refusal = {status: 422, message: 'content is over 200000 bytes'};
    vi.mocked(fetch).mockImplementation((_path, init) =>
      Promise.resolve(
        init?.method === 'POST'
          ? new Response(JSON.stringify(refusal), {status: 422})
          : new Response('{"id":1}'),
      ),
    );
    open('/');
    await waitFor(() =>
      expect(bar()).toHaveTextContent(/content is over 200000 bytes/),
    );
    expect(await title()).toHaveValue('My draft');
    expect(localStorage.getItem('lilt:draft')).toContain('My draft');
  });

  it('says why a draft has to wait', async () => {
    writeDraft('one', 'My draft');
    const message = 'Lilt is out of room for now';
    vi.mocked(fetch).mockImplementation((_path, init) =>
      Promise.resolve(
        init?.method === 'POST'
          ? new Response(JSON.stringify({message}), {status: 503})
          : new Response('{"id":1}'),
      ),
    );
    open('/');
    await waitFor(() =>
      expect(bar()).toHaveTextContent(
        `This draft is not in your documents yet: ${message}. It is kept in this browser.`,
      ),
    );
    expect(localStorage.getItem('lilt:draft')).toContain('My draft');
  });

  it('adopts the draft from /documents too', async () => {
    writeDraft('one', 'My draft');
    open('/documents');
    expect(await title()).toHaveValue('My draft');
  });
});

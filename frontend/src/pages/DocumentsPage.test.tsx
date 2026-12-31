import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {UserEvent} from '@testing-library/user-event';
import {MemoryRouter, Route, Routes, useLocation} from 'react-router';
import {beforeEach, describe, expect, it} from 'vitest';
import {rememberDocument} from '../components/documents/lastDocument';
import {fakeApi, makeDocument, poem, song} from '../test/documentsApi';
import {jsonResponse} from '../test/utils';
import {DocumentsPage} from './DocumentsPage';

function Address() {
  return <p>At {useLocation().pathname}</p>;
}

function show(client = new QueryClient()) {
  client.setDefaultOptions({queries: {retry: false}});
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/documents']}>
        <Routes>
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="*" element={<Address />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function showList() {
  const user = userEvent.setup();
  show();
  await screen.findByRole('link', {name: /Porch light/});
  return user;
}

const titles = () =>
  screen
    .queryAllByRole('link')
    .map(link => link.firstElementChild?.textContent);
const link = (name: RegExp) => screen.getByRole('link', {name});
const lost = () => Promise.reject(new TypeError('Failed to fetch'));
const filterBox = () => screen.getByRole('textbox', {name: /Filter/});

let api: ReturnType<typeof fakeApi>;

beforeEach(() => {
  rememberDocument(null);
  api = fakeApi();
});

describe('the list', () => {
  it('shows each document and starts on the first', async () => {
    await showList();
    expect(titles()).toEqual(['Porch light', 'Salt and cedar', 'Untitled']);
    expect(link(/Porch light/)).toHaveAccessibleName(
      'Porch light song 1 line 1 min ago',
    );
    expect(link(/Salt/)).toHaveAccessibleName(
      'Salt and cedar poem 8 lines 2 min ago',
    );
    expect(link(/Porch light/)).toHaveFocus();
  });

  it('says it is loading, not empty', async () => {
    api.on('GET /api/documents', () => new Promise<Response>(() => {}));
    show();
    expect(
      await screen.findByText('Loading your documents'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No documents yet/)).not.toBeInTheDocument();
  });

  it('says how to start when there are none', async () => {
    api.state.documents = [];
    show();
    expect(
      await screen.findByText('No documents yet. Press N to start one.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('offers to try again after an error', async () => {
    const user = userEvent.setup();
    api.on('GET /api/documents', lost);
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your documents did not load. Lilt could not be reached.',
    );
    expect(screen.queryByText(/No documents yet/)).not.toBeInTheDocument();

    api.restore('GET /api/documents');
    await user.click(screen.getByRole('button', {name: 'Try again'}));
    expect(await screen.findByText('Porch light')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows what it has at once, and says when that may be old', async () => {
    const client = new QueryClient();
    client.setQueryData(['documents'], [makeDocument(5, 'Kept')]);
    api.on('GET /api/documents', () => jsonResponse({message: 'oops'}, 500));
    show(client);
    expect(titles()).toEqual(['Kept']);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This list may be out of date. The server had a problem.',
    );
    expect(titles()).toEqual(['Kept']);
  });

  it('refreshes a list it already has', async () => {
    const client = new QueryClient();
    client.setQueryData(['documents'], [makeDocument(5, 'Old')]);
    show(client);
    await waitFor(() => expect(titles()).toHaveLength(3));
  });

  it.each(['/api/me', '/api/documents'])(
    'goes to sign in when %s says nobody is signed in',
    async path => {
      api.on(`GET ${path}`, () => jsonResponse({message: 'sign in'}, 401));
      show();
      expect(await screen.findByText('At /login')).toBeInTheDocument();
    },
  );
});

describe('keys', () => {
  it('moves with J, K and the arrows, and stops at the ends', async () => {
    const user = await showList();
    await user.keyboard('j');
    expect(link(/Salt/)).toHaveFocus();
    await user.keyboard('{ArrowDown}j');
    expect(link(/Untitled/)).toHaveFocus();
    await user.keyboard('k{ArrowUp}k');
    expect(link(/Porch/)).toHaveFocus();
  });

  it('opens with Enter, and comes back to the same document', async () => {
    const user = await showList();
    await user.keyboard('j{Enter}');
    expect(screen.getByText('At /documents/2')).toBeInTheDocument();
    show();
    await waitFor(() => expect(link(/Salt/)).toHaveFocus());
  });

  it('opens with a click', async () => {
    const user = await showList();
    await user.click(screen.getByText('Salt and cedar'));
    expect(screen.getByText('At /documents/2')).toBeInTheDocument();
  });

  it('ignores keys with a modifier', async () => {
    const user = await showList();
    await user.keyboard('{Control>}j{/Control}{Meta>}x{/Meta}{Alt>}n{/Alt}');
    expect(link(/Porch/)).toHaveFocus();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.bodies('POST /api/documents')).toEqual([]);
  });

  it('ignores keys under a dialog', async () => {
    const user = await showList();
    await user.keyboard('xjn');
    await user.click(screen.getByRole('button', {name: 'Keep it'}));
    expect(link(/Porch/)).toHaveFocus();
    expect(api.bodies('POST /api/documents')).toEqual([]);
  });
});

describe('a new document', () => {
  it('is made once however often N is pressed, then opened', async () => {
    let answer = (_: Response) => {};
    api.on(
      'POST /api/documents',
      () => new Promise<Response>(resolve => (answer = resolve)),
    );
    const user = await showList();
    await user.keyboard('n');
    await user.keyboard('{n>5/}');
    expect(api.bodies('POST /api/documents')).toHaveLength(1);
    answer(jsonResponse(makeDocument(9, ''), 201));
    expect(await screen.findByText('At /documents/9')).toBeInTheDocument();
  });

  it('says when Lilt takes no more', async () => {
    api.on('POST /api/documents', () =>
      jsonResponse({message: 'Lilt is out of room for now'}, 503),
    );
    const user = await showList();
    await user.keyboard('n');
    expect(
      await screen.findByText(
        'There is no new document. The server said: Lilt is out of room for now.',
      ),
    ).toBeInTheDocument();
  });

  it('reports a failure, and tries again with the same key', async () => {
    api.on('POST /api/documents', lost);
    const user = await showList();
    await user.keyboard('n');
    expect(
      await screen.findByText(/There is no new document. Lilt could not/),
    ).toBeInTheDocument();

    api.restore('POST /api/documents');
    await user.click(screen.getByRole('button', {name: 'New'}));
    expect(await screen.findByText('At /documents/10')).toBeInTheDocument();
    const [first, second] = api.bodies('POST /api/documents');
    expect(first).toEqual({clientKey: expect.any(String) as string});
    expect(second).toEqual(first);
  });
});

describe('the filter', () => {
  it('matches every word in the title or the tags', async () => {
    const user = await showList();
    await user.keyboard('/');
    expect(filterBox()).toHaveFocus();
    await user.keyboard('POEM ced');
    expect(titles()).toEqual(['Salt and cedar']);
    await user.clear(filterBox());
    await user.keyboard('song');
    expect(titles()).toEqual(['Porch light']);
    await user.keyboard('zz');
    expect(titles()).toEqual([]);
    expect(screen.getByText(/No document matches that/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Clear the filter'}));
    expect(titles()).toHaveLength(3);
  });

  it('is left by the first Escape and cleared by the second', async () => {
    const user = await showList();
    await user.keyboard('/salt{Escape}');
    expect(titles()).toEqual(['Salt and cedar']);
    expect(link(/Salt/)).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(titles()).toHaveLength(3);
    expect(link(/Salt/)).toHaveFocus();
  });

  it('moves and opens while typing', async () => {
    const user = await showList();
    await user.keyboard('/l{ArrowDown}');
    expect(filterBox()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('At /documents/2')).toBeInTheDocument();
  });
});

describe('duplicate', () => {
  it('selects the copy', async () => {
    const user = await showList();
    await user.keyboard('jd');
    await waitFor(() => expect(titles()).toHaveLength(4));
    const [copy] = screen.getAllByRole('link', {name: /Salt/});
    await waitFor(() => expect(copy).toHaveFocus());
  });

  it('reports a failure', async () => {
    api.on('POST /api/documents/1/duplicate', () =>
      jsonResponse({message: 'not found'}, 404),
    );
    const user = await showList();
    await user.keyboard('d');
    expect(
      await screen.findByText(
        '“Porch light” was not duplicated. It has been deleted somewhere else.',
      ),
    ).toBeInTheDocument();
  });
});

describe('delete', () => {
  async function deleteSelected(user: UserEvent) {
    await user.keyboard('x');
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', {name: 'Delete'}));
  }

  it('asks first', async () => {
    const user = await showList();
    await user.keyboard('x');
    expect(
      screen.getByRole('dialog', {name: 'Delete “Porch light”?'}),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Keep it'}));
    expect(titles()).toHaveLength(3);
    expect(link(/Porch/)).toHaveFocus();
    expect(api.bodies('DELETE /api/documents/1')).toEqual([]);
  });

  it('selects the next one, or the last', async () => {
    const user = await showList();
    await user.keyboard('j');
    await deleteSelected(user);
    await waitFor(() => expect(link(/Untitled/)).toHaveFocus());
    await deleteSelected(user);
    await waitFor(() => expect(link(/Porch/)).toHaveFocus());
    await deleteSelected(user);
    expect(await screen.findByText(/No documents yet/)).toBeInTheDocument();
  });

  it('puts the document back in its place if it fails', async () => {
    api.on('DELETE /api/documents/2', lost);
    const user = await showList();
    await user.keyboard('j');
    await deleteSelected(user);
    expect(
      await screen.findByText(/“Salt and cedar” was not deleted. Lilt could/),
    ).toBeInTheDocument();
    expect(titles()).toEqual(['Porch light', 'Salt and cedar', 'Untitled']);
  });

  it('does not mind that it is already gone', async () => {
    api.on('DELETE /api/documents/1', () => {
      api.state.documents = api.state.documents.slice(1);
      return jsonResponse({message: 'not found'}, 404);
    });
    const user = await showList();
    await deleteSelected(user);
    await waitFor(() => expect(titles()).toHaveLength(2));
    expect(screen.queryByText(/was not deleted/)).not.toBeInTheDocument();
  });
});

describe('the mouse', () => {
  it('has a menu on every row', async () => {
    const user = await showList();
    await user.click(
      screen.getByRole('button', {name: 'Actions for Salt and cedar'}),
    );
    await user.click(screen.getByRole('menuitem', {name: 'Tags'}));
    expect(
      screen.getByRole('dialog', {name: 'Tags for Salt and cedar'}),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Close'}));
    expect(link(/Salt/)).toHaveFocus();
  });

  it('has every action in the bar', async () => {
    const user = await showList();
    await user.click(screen.getByRole('button', {name: 'Filter'}));
    expect(filterBox()).toHaveFocus();
    await user.click(screen.getByRole('button', {name: 'Delete'}));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('tags', () => {
  const box = (name: string) => screen.getByRole('checkbox', {name});
  const typed = () =>
    screen.getByRole('textbox', {name: 'Find or create a tag'});

  async function showTags() {
    const user = await showList();
    await user.keyboard('t');
    await screen.findByRole('checkbox', {name: 'song'});
    return user;
  }

  it('shows which tags the document has', async () => {
    await showTags();
    expect(typed()).toHaveFocus();
    expect(box('song')).toBeChecked();
    expect(box('poem')).not.toBeChecked();
  });

  it('toggles the tag that was typed', async () => {
    const user = await showTags();
    await user.keyboard('po{Enter}');
    await waitFor(() => expect(box('poem')).toBeChecked());
    expect(typed()).toHaveValue('');
    await waitFor(() =>
      expect(api.bodies('PATCH /api/documents/1')).toEqual([{tagIds: [2, 1]}]),
    );
  });

  it('sends the whole set each time, in order', async () => {
    const user = await showTags();
    await user.click(box('poem'));
    await user.click(box('song'));
    await waitFor(() => expect(api.state.documents[0]?.tags).toEqual([poem]));
    expect(box('poem')).toBeChecked();
    expect(box('song')).not.toBeChecked();
  });

  it('undoes and reports a change that fails', async () => {
    api.on('PATCH /api/documents/1', lost);
    const user = await showTags();
    await user.click(box('poem'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '“poem” was not added. Lilt could not be reached.',
    );
    expect(box('poem')).not.toBeChecked();
  });

  it('creates a tag and puts it on the document', async () => {
    const user = await showTags();
    await user.keyboard('blues{Enter}');
    await waitFor(() => expect(box('blues')).toBeChecked());
    expect(api.bodies('POST /api/tags')).toEqual([{name: 'blues'}]);
    await waitFor(() =>
      expect(api.state.documents[0]?.tags.map(tag => tag.name)).toEqual([
        'song',
        'blues',
      ]),
    );
  });

  it('can create a tag whose name is part of another', async () => {
    const user = await showTags();
    await user.keyboard('so{ArrowUp}{Enter}');
    await waitFor(() => expect(box('so')).toBeChecked());
  });

  it('says what to do about a name that is taken or too long', async () => {
    const user = await showTags();
    api.on('POST /api/tags', () => jsonResponse({message: 'conflict'}, 409));
    await user.keyboard('new{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already have a tag called “new”. Use another name.',
    );
    const message = 'you have reached 200 tags: delete some to add more';
    api.on('POST /api/tags', () => jsonResponse({message}, 422));
    await user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        `The tag was not saved. The server said: ${message}.`,
      ),
    );
    await user.keyboard(`${'w'.repeat(48)}{Enter}`);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'A tag name can have at most 50 characters. Use a shorter one.',
      ),
    );
  });

  it('renames and recolours a tag', async () => {
    const user = await showTags();
    await user.keyboard('{ArrowDown}je');
    const dialog = screen.getByRole('dialog', {name: 'Edit tag'});
    const name = within(dialog).getByRole('textbox', {name: 'Name'});
    expect(name).toHaveFocus();
    expect(within(dialog).getByRole('radio', {name: 'Amber'})).toBeChecked();
    await user.click(within(dialog).getByRole('radio', {name: 'Teal'}));
    await user.clear(name);
    await user.keyboard('ballad{Enter}');
    await waitFor(() => expect(box('ballad')).toBeChecked());
    expect(api.bodies('PATCH /api/tags/1')).toEqual([
      {name: 'ballad', color: 3},
    ]);
    expect(
      screen.getByRole('link', {name: /ballad/, hidden: true}),
    ).toBeInTheDocument();
  });

  it('keeps the form open when the new name is taken', async () => {
    const user = await showTags();
    await user.click(screen.getByRole('button', {name: 'Edit song'}));
    await user.clear(screen.getByRole('textbox', {name: 'Name'}));
    await user.keyboard('poem{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already have a tag called “poem”. Use another name.',
    );
    await user.keyboard('s');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'Cancel'}));
    expect(box('song')).toHaveFocus();
  });

  it('deletes a tag everywhere once that is confirmed', async () => {
    api.state.documents = [
      makeDocument(1, 'Porch light', [song]),
      makeDocument(2, 'Salt', [poem, song]),
    ];
    const user = await showTags();
    await user.keyboard('{ArrowDown}jx');
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '2 documents have it.',
    );
    await user.click(screen.getByRole('button', {name: 'Keep tag'}));
    expect(box('song')).toHaveFocus();

    await user.keyboard('x');
    await user.click(screen.getByRole('button', {name: 'Delete tag'}));
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', {name: 'song'})).toBeNull(),
    );
    expect(typed()).toHaveFocus();
    expect(api.state.documents.map(({tags}) => tags)).toEqual([[], [poem]]);
  });

  it('offers to try again when the tags do not load', async () => {
    api.on('GET /api/tags', () => jsonResponse({message: 'oops'}, 500));
    const user = await showList();
    await user.keyboard('t');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your tags did not load.',
    );
    api.restore('GET /api/tags');
    await user.click(screen.getByRole('button', {name: 'Try again'}));
    expect(
      await screen.findByRole('checkbox', {name: 'song'}),
    ).toBeInTheDocument();
  });
});

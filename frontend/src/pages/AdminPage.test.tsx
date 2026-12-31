import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, expect, it, vi} from 'vitest';
import type {Stats, UserUsage} from '../api/admin';
import {App} from '../App';
import {accountApi, ann, refuse} from '../test/accountApi';
import {jsonResponse, renderWithProviders} from '../test/utils';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

const admin = {...ann, admin: true};
const stats: Stats = {
  users: {total: 1042, new: 6, active: 17},
  days: [
    {day: '2026-12-30', visits: 0, visitors: 0, signups: 0},
    {day: '2026-12-31', visits: 9, visitors: 4, signups: 3},
  ],
  storage: {used: 12_000_000, limit: 700_000_000},
  written: {used: 4_120_000, limit: 5_000_000_000},
  signups: {open: true, locked: false, today: 3, limit: 100},
};
const users: UserUsage[] = [
  usage(1, 'ann@lilt.test', '2026-12-31', 5),
  usage(2, 'cleo@lilt.test', '2026-12-28', 4120),
  {...usage(3, 'ben@lilt.test', null, 0), emailVerified: false},
];

function usage(
  id: number,
  email: string,
  lastActive: string | null,
  words: number,
): UserUsage {
  return {
    ...{id, email, lastActive, words, emailVerified: true},
    ...{createdAt: '2026-12-02T10:00:00Z', activeDays: 2},
    ...{documents: 1, bytes: words * 5},
  };
}

const user = userEvent.setup();
let api: ReturnType<typeof accountApi>;

function open(change: Partial<Stats> = {}, who: typeof ann | null = admin) {
  api = accountApi({user: who});
  api.on('GET /api/admin/stats', () => jsonResponse({...stats, ...change}));
  api.on('GET /api/admin/users', () => jsonResponse(users));
  renderWithProviders(<App />, {route: '/admin'});
}

const emails = async () => {
  const table = await screen.findByRole('table', {name: ''});
  return within(table)
    .getAllByRole('rowheader')
    .map(cell => cell.textContent.replace('@lilt.test', ''));
};

beforeEach(() => {
  localStorage.clear();
});

it.each([
  ['someone else', ann],
  ['nobody', null],
])('does not exist for %s', async (_, who) => {
  open({}, who);
  expect(
    await screen.findByRole('heading', {name: 'Page not found'}),
  ).toBeInTheDocument();
  expect(api.bodies('GET /api/admin/stats')).toHaveLength(0);
});

it('shows the numbers', async () => {
  open();
  expect(await screen.findByText('12 MB of 700 MB')).toBeInTheDocument();
  expect(screen.getByText('Written today: 4.1 MB of 5 GB')).toBeInTheDocument();
  expect(screen.getByText('3 of 100 today.')).toBeInTheDocument();
  expect(screen.getByText('1,042')).toHaveTextContent('1,042 +6');
  expect(screen.getByText(/Counted since 30 Dec/)).toBeInTheDocument();
  const days = screen.getByRole('table', {name: 'Numbers per day'});
  expect(
    within(days).getByRole('row', {name: '31 Dec 4 9 3'}),
  ).toBeInTheDocument();
});

it('reads a chart out with the arrow keys and the pointer', async () => {
  open();
  const chart = await screen.findByRole('slider', {name: 'Visitors per day'});
  const reads = (text: string) =>
    expect(chart).toHaveAttribute('aria-valuetext', text);
  reads('31 Dec: 4');
  chart.focus();
  await user.keyboard('{ArrowLeft}');
  reads('30 Dec: 0');
  await user.keyboard('{ArrowLeft}');
  reads('29 Dec: not counted');
  await user.keyboard('{Home}{ArrowLeft}');
  reads('2 Dec: not counted');
  await user.keyboard('{End}{ArrowRight}');
  reads('31 Dec: 4');

  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 0, 300, 80),
  );
  fireEvent.pointerMove(chart, {clientX: 385});
  reads('30 Dec: 0');
  fireEvent.pointerLeave(chart);
  reads('31 Dec: 4');
});

it('sorts users, with those who have no value last', async () => {
  open();
  expect(await emails()).toEqual(['ann', 'cleo', 'bennot confirmed']);
  await user.click(screen.getByRole('button', {name: /Last active/}));
  expect(await emails()).toEqual(['cleo', 'ann', 'bennot confirmed']);
  await user.click(screen.getByRole('button', {name: 'Words'}));
  expect(await emails()).toEqual(['cleo', 'ann', 'bennot confirmed']);
  await user.click(screen.getByRole('button', {name: 'User'}));
  expect(await emails()).toEqual(['ann', 'bennot confirmed', 'cleo']);
  expect(screen.getByRole('columnheader', {name: /User/})).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  expect(screen.getByText('3 days ago')).toBeInTheDocument();
});

it('closes sign-ups, and says when it cannot', async () => {
  open();
  api.on(
    'PUT /api/admin/signups',
    refuse(409, 'sign-ups are closed in the server’s settings'),
  );
  const toggle = await screen.findByRole('switch', {name: 'New sign-ups'});
  await user.click(toggle);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Sign-ups were not changed. The server said: sign-ups are closed',
  );
  expect(toggle).toBeChecked();

  api.on('PUT /api/admin/signups', () =>
    jsonResponse({...stats.signups, open: false}),
  );
  await user.click(toggle);
  await waitFor(() =>
    expect(
      screen.getByRole('switch', {name: 'New sign-ups'}),
    ).not.toBeChecked(),
  );
  expect(api.bodies('PUT /api/admin/signups')).toEqual([
    {open: false},
    {open: false},
  ]);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('cannot open sign-ups that the server keeps closed', async () => {
  open({signups: {open: false, locked: true, today: 0, limit: 100}});
  expect(
    await screen.findByRole('switch', {name: 'New sign-ups'}),
  ).toBeDisabled();
  expect(screen.getByText(/LILT_SIGNUPS_OPEN/)).toBeInTheDocument();
});

it('says when the numbers do not load', async () => {
  open();
  api.on('GET /api/admin/users', refuse(500, 'Internal Server Error'));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Some numbers did not load. The server had a problem.',
  );
});

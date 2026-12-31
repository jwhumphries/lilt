import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {AppContext} from './app';
import {toggleReorder} from './screens';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.doUnmock('../reorder/Reorder');
  vi.resetModules();
});

it('stays in Write and says so when Reorder cannot load', async () => {
  vi.doMock('../reorder/Reorder', () => {
    throw new Error('offline');
  });
  const app = new AppContext();
  toggleReorder(app);
  await vi.waitFor(() =>
    expect(app.editor.status).toMatch(/^Reorder unavailable/),
  );
  expect(app.view.screen).toBe('write');
});

it('does not open under someone who went on writing', async () => {
  const app = new AppContext();
  toggleReorder(app);
  app.editor.replaceContent('more', {userEvent: 'input'});
  await vi.waitFor(() => expect(app.Reorder).not.toBeNull());
  await Promise.resolve();
  expect(app.view.screen).toBe('write');
});

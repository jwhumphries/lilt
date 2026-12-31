import {EditorView} from '@codemirror/view';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {defaultSettings, updateSettings} from '../storage/settings';
import {EditorController} from './controller';

vi.mock('../api/dictionary', () => ({
  fetchDictionary: vi.fn(() => Promise.resolve('')),
}));

const cleanups: Array<() => void> = [];

function open() {
  const editor = new EditorController();
  const parent = document.body.appendChild(document.createElement('div'));
  const unmount = editor.mount(parent, document.createElement('header'));
  const stop = editor.start();
  cleanups.push(() => {
    unmount();
    stop();
    parent.remove();
  });
  const view = EditorView.findFromDOM(parent)!;
  const press = (key: string) =>
    view.contentDOM.dispatchEvent(
      new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}),
    );
  return {editor, view, press};
}

beforeEach(() => {
  localStorage.clear();
  updateSettings({...defaultSettings, vim: true});
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.doUnmock('./vim');
  vi.resetModules();
});

it('types nothing between opening the page and vim arriving', async () => {
  const {editor, view, press} = open();
  expect(editor.mode).toBe('Loading vim');
  expect(view.state.readOnly).toBe(true);
  press('Enter');
  expect(editor.content).toBe('');
  await vi.waitFor(() => expect(editor.mode).toBe('Normal'));
  expect(view.state.readOnly).toBe(false);
});

it('stays plain when vim is turned off again before it arrives', async () => {
  const {editor, view} = open();
  updateSettings({vim: false});
  expect(view.state.readOnly).toBe(false);
  await import('./vim');
  await Promise.resolve();
  expect(editor.mode).toBe('Write');
});

it('says so when vim cannot load, and types as usual', async () => {
  vi.doMock('./vim', () => {
    throw new Error('offline');
  });
  const {editor, press} = open();
  await vi.waitFor(() => expect(editor.status).toMatch(/^Vim keys unavail/));
  expect(editor.mode).toBe('Write');
  press('Enter');
  expect(editor.content).toBe('\n');
  updateSettings({vim: false});
  expect(editor.status).toBeUndefined();
});

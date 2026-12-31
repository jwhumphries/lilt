import {getSettings, updateSettings} from '../storage/settings';
import type {OverlayId, ThemeSetting} from '../storage/settings';
import type {SaveState} from '../storage/store';
import {accountCommands} from './account';
import type {AppContext} from './app';
import {copyAllText} from './copyAllText';
import {newDocument, saveAsNew} from './documents';
import {inScratchpad, moveLines, toggleScratchpad} from './scratchpad';
import {toggleReorder} from './screens';
import {addStanza, copyStanza} from './stanzas';

export interface Command {
  id: string;
  /** Its name in the bar, the shortcuts and, without a `title`, the palette. */
  label: string;
  /** Its name in the bar, when that depends on what it would do now. */
  barLabel?: (app: AppContext) => string;
  /** Its name in the palette, when that depends on what it would do now. */
  title?: (app: AppContext) => string;
  /** Without it, always. */
  when?: (app: AppContext) => boolean;
  /** Works in the text, in the title and on the page: see `matchesKey`. */
  key?: string;
  /** Vim's `:name`. `prefix` is the shortest form that runs it. */
  ex?: {name: string; prefix: string};
  /**
   * `choice` stands beside the message in the bar that asks for it, `corner`
   * at the top of the page, away from the tools for writing.
   */
  bar?: 'toggle' | 'action' | 'pinned' | 'choice' | 'corner';
  /** Whether its button in the bar is on. */
  pressed?: (app: AppContext) => boolean;
  run: (app: AppContext) => void;
}

/** Every action in the app. The palette, bar, keys and `:` commands use it. */
export const commands: Command[] = [
  overlay('rhyme', 'Rhyme', 'Alt-1'),
  overlay('lineSyllables', 'Line syllables', 'Alt-2'),
  overlay('wordSyllables', 'Word syllables', 'Alt-3'),
  overlay('words', 'Words', 'Alt-4'),
  overlay('alliteration', 'Alliteration', 'Alt-5'),
  overlay('stress', 'Stress', 'Alt-6'),
  {
    id: 'zen',
    label: 'Zen',
    title: ({editor}) => (editor.zen ? 'Leave zen' : 'Hide everything (zen)'),
    key: 'Alt-0',
    ex: {name: 'zen', prefix: 'zen'},
    when: inWrite,
    run: ({editor}) => editor.toggleZen(),
  },
  {id: 'newStanza', label: 'New stanza', run: addStanza},
  {id: 'duplicateStanza', label: 'Duplicate stanza', run: copyStanza},
  {
    id: 'scratchpad',
    label: 'Scratchpad',
    title: ({view}) => `${view.scratchpad ? 'Hide' : 'Show'} scratchpad`,
    key: 'Mod-/',
    ex: {name: 'scratch', prefix: 'scratch'},
    bar: 'action',
    pressed: ({view}) => view.scratchpad,
    run: toggleScratchpad,
  },
  {
    id: 'reorder',
    label: 'Switch Write and Reorder',
    barLabel: app => (inWrite(app) ? 'Reorder' : 'Write'),
    title: app => (inWrite(app) ? 'Reorder lines' : 'Back to writing'),
    key: 'Mod-e',
    ex: {name: 'reorder', prefix: 'reorder'},
    bar: 'action',
    run: toggleReorder,
  },
  {
    id: 'moveLines',
    label: 'Send line to scratchpad, or bring it back',
    title: app =>
      inScratchpad(app)
        ? 'Bring line back from scratchpad'
        : 'Send line to scratchpad',
    key: 'Alt-s',
    run: moveLines,
  },
  {
    id: 'copy',
    label: 'Copy all text',
    run: ({editor}) => void copyAllText(editor),
  },
  {
    id: 'save',
    label: 'Save now',
    ex: {name: 'write', prefix: 'w'},
    run: ({editor}) => editor.saveNow(),
  },
  {
    id: 'keepMine',
    label: 'Keep mine',
    bar: 'choice',
    when: needs('choice'),
    run: ({store}) => {
      if (store.kind === 'document') void store.keepMine();
    },
  },
  {
    id: 'loadOther',
    label: 'Load the other version',
    bar: 'choice',
    when: needs('choice'),
    run: ({store}) => {
      if (store.kind === 'document') void store.loadOther();
    },
  },
  {
    id: 'saveAsNew',
    label: 'Save as a new document',
    bar: 'choice',
    when: needs('newDocument'),
    run: app => void saveAsNew(app),
  },
  {
    id: 'signIn',
    label: 'Sign in',
    bar: 'choice',
    when: needs('signIn'),
    run: ({nav}) => nav?.open('/login'),
  },
  {
    id: 'documents',
    label: 'Documents',
    bar: 'corner',
    when: isSignedIn,
    run: ({nav}) => nav?.open('/documents'),
  },
  {
    id: 'newDocument',
    label: 'New document',
    when: isSignedIn,
    run: app => void newDocument(app),
  },
  {
    id: 'vim',
    label: 'Vim keys',
    title: () => (getSettings().vim ? 'Turn off vim keys' : 'Turn on vim keys'),
    run: () => updateSettings({vim: !getSettings().vim}),
  },
  ...accountCommands,
  theme('light', 'Light theme'),
  theme('dark', 'Dark theme'),
  theme('system', 'System theme'),
  {
    id: 'shortcuts',
    label: 'Keyboard shortcuts',
    run: app => app.show({dialog: 'shortcuts'}),
  },
  {
    id: 'startOver',
    label: 'Start over',
    when: ({store}) => store.kind === 'draft',
    run: app => app.show({dialog: 'startOver'}),
  },
  {
    id: 'palette',
    label: 'Commands',
    key: 'Mod-k',
    bar: 'pinned',
    run: app => app.show({dialog: 'palette'}),
  },
];

export function isAvailable({when}: Command, app: AppContext) {
  return when?.(app) ?? true;
}

export function commandTitle({label, title}: Command, app: AppContext) {
  return title?.(app) ?? label;
}

// Reorder always shows rhymes and nothing else, so overlays and zen wait.
function inWrite({view}: AppContext) {
  return view.screen === 'write';
}

function isSignedIn({nav}: AppContext) {
  return nav?.signedIn ?? false;
}

function needs(need: SaveState['needs']) {
  return ({store}: AppContext) => store.state.needs === need;
}

function overlay(id: OverlayId, label: string, key: string): Command {
  return {
    id: `overlay.${id}`,
    label,
    title: ({editor}) => {
      const shown = getSettings().overlays[id] && !editor.zen;
      return `${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`;
    },
    key,
    bar: 'toggle',
    when: inWrite,
    pressed: () => getSettings().overlays[id],
    run: ({editor}) => editor.toggleOverlay(id),
  };
}

function theme(setting: ThemeSetting, label: string): Command {
  return {
    id: `theme.${setting}`,
    label,
    run: () => updateSettings({theme: setting}),
  };
}

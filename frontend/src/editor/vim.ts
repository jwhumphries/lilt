import {Facet} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {ViewPlugin} from '@codemirror/view';
import type {EditorView} from '@codemirror/view';
import {getCM, Vim, vim} from '@replit/codemirror-vim';
import {commands} from '../commands/registry';
import type {Command} from '../commands/registry';
import {needsArrows} from './titleKeys';

type RunCommand = (command: Command) => void;

interface VimOptions {
  /** Told the name of vim's mode, and null when vim goes away. */
  onMode: (name: string | null) => void;
  runCommand: RunCommand;
}

// Vim's own registry of `:` commands is global, so each editor says who runs
// them. The plugin already has `:noh`.
const exRunner = Facet.define<RunCommand>();

for (const command of commands) {
  if (!command.ex) continue;
  Vim.defineEx(command.ex.name, command.ex.prefix, cm => {
    const {state} = cm.cm6 as EditorView;
    // Vim focuses the text once this returns; the command may focus elsewhere.
    queueMicrotask(() => state.facet(exRunner)[0]?.(command));
  });
}

interface ModeChange {
  mode: string;
  subMode?: string;
}

const modeNames: Record<string, string> = {
  normal: 'Normal',
  insert: 'Insert',
  replace: 'Replace',
  visual: 'Visual',
  'visual linewise': 'Visual line',
  'visual blockwise': 'Visual block',
};

/** Load this file with `import()`: most writers never need it. */
export function vimKeys({onMode, runCommand}: VimOptions): Extension {
  const watchMode = ViewPlugin.define(view => {
    const cm = getCM(view);
    const onChange = ({mode, subMode}: ModeChange) =>
      onMode(modeNames[subMode ? `${mode} ${subMode}` : mode] ?? 'Normal');
    cm?.on('vim-mode-change', onChange);
    onChange({mode: 'normal'});
    return {
      destroy() {
        cm?.off('vim-mode-change', onChange);
        onMode(null);
      },
    };
  });
  return [vim(), watchMode, exRunner.of(runCommand), needsArrows.of(vimIsBusy)];
}

/** True while vim is part way through a command or has a selection. */
function vimIsBusy(view: EditorView): boolean {
  const state = getCM(view)?.state.vim;
  return Boolean(state && (state.status || state.visualMode));
}

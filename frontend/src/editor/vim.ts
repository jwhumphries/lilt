import {Facet} from '@codemirror/state';
import type {Extension} from '@codemirror/state';
import {ViewPlugin} from '@codemirror/view';
import type {EditorView} from '@codemirror/view';
import {getCM, Vim, vim} from '@replit/codemirror-vim';
import {exCommands} from './bindings';
import type {EditorController} from './controller';

/** Which document `:` commands act on. Vim's own registry is global. */
export const exTarget = Facet.define<EditorController>();

for (const {name, prefix, run} of exCommands) {
  Vim.defineEx(name, prefix, cm => {
    const {state} = cm.cm6 as EditorView;
    const [editor] = state.facet(exTarget);
    if (editor) run(editor);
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

/** Reports the name of vim's mode, and null when vim goes away. */
export function vimKeys(onMode: (name: string | null) => void): Extension {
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
  return [vim(), watchMode];
}

/** True while vim is part way through a command or has a selection. */
export function vimIsBusy(view: EditorView): boolean {
  const state = getCM(view)?.state.vim;
  return Boolean(state && (state.status || state.visualMode));
}

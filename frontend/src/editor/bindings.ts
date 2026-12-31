import type {EditorController} from './controller';
import type {AppKey} from './keys';
import type {OverlayId} from '../storage/settings';

export const overlayKeys: Array<{id: OverlayId; label: string; key: string}> = [
  {id: 'rhyme', label: 'Rhyme', key: 'Alt-1'},
  {id: 'lineSyllables', label: 'Line syllables', key: 'Alt-2'},
  {id: 'wordSyllables', label: 'Word syllables', key: 'Alt-3'},
  {id: 'words', label: 'Words', key: 'Alt-4'},
  {id: 'alliteration', label: 'Alliteration', key: 'Alt-5'},
  {id: 'stress', label: 'Stress', key: 'Alt-6'},
];

/** Every app key. They work in the text, in the title and on the page. */
export function createKeys(editor: EditorController): AppKey[] {
  return [
    ...overlayKeys.map(({id, key}) => ({
      key,
      run: () => editor.toggleOverlay(id),
    })),
    {key: 'Alt-0', run: editor.toggleZen},
  ];
}

interface ExCommand {
  name: string;
  /** The shortest form that runs it. */
  prefix: string;
  run: (editor: EditorController) => void;
}

/** Vim's `:` commands. The plugin already has `:noh`. */
export const exCommands: ExCommand[] = [
  {name: 'write', prefix: 'w', run: editor => editor.saveNow()},
  {name: 'zen', prefix: 'zen', run: editor => editor.toggleZen()},
];

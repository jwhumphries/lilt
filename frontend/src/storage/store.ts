import type {DocumentText} from './text';

export interface SaveState {
  /** Null for the draft, and while `message` says more. */
  progress: 'Saving' | 'Saved' | null;
  message: string | null;
  /** The text is nowhere but on the screen. */
  atRisk: boolean;
  /** What the writer has to decide or do before saving can go on. */
  needs: 'choice' | 'signIn' | 'newDocument' | null;
}

export interface StoreEvents {
  /** Text from elsewhere takes the place of what is on the screen. */
  onText: (text: DocumentText) => void;
  onState: () => void;
}

/** Where the open text lives: the browser draft or a document. */
export interface TextStore {
  readonly text: DocumentText;
  /** Stays the same object until it changes. */
  readonly state: SaveState;
  /** Returns a stop, which saves what is left. */
  start: (events: StoreEvents) => () => void;
  update: (text: DocumentText) => void;
  saveNow: () => void;
}

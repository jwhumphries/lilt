import {describe, expect, it, vi} from 'vitest';
import {guess} from '../analysis';
import type {Pronunciation} from '../analysis';
import {createDictionary} from './client';
import type {DictionaryMessage, DictionaryRequest} from './protocol';

class FakeWorker extends EventTarget {
  readonly sent: DictionaryRequest[] = [];
  terminate = vi.fn();
  postMessage(message: DictionaryRequest) {
    this.sent.push(message);
  }
  reply(data: DictionaryMessage) {
    this.dispatchEvent(new MessageEvent('message', {data}));
  }
}

const said: Pronunciation = {source: 'dict', phones: [['AY1']], syllables: 1};

function setup() {
  const worker = new FakeWorker();
  const onUpdate = vi.fn();
  const onError = vi.fn();
  const dictionary = createDictionary(
    {onUpdate, onError},
    () => worker as unknown as Worker,
  );
  return {worker, onUpdate, onError, dictionary};
}

describe('createDictionary', () => {
  it('sends each new word once, one batch per request', () => {
    const {worker, dictionary} = setup();
    dictionary.request(['a', 'b', 'a']);
    dictionary.request(['b', 'c']);
    dictionary.request(['a', 'c']);
    expect(worker.sent.map(({words}) => words)).toEqual([['a', 'b'], ['c']]);
    expect(new Set(worker.sent.map(({id}) => id)).size).toBe(2);
  });

  it('fills the lexicon and calls back when answers arrive', () => {
    const {worker, onUpdate, onError, dictionary} = setup();
    dictionary.request(['i']);
    expect(dictionary.lexicon.get('i')).toBeUndefined();
    expect(onUpdate).not.toHaveBeenCalled();

    worker.reply({id: worker.sent[0]!.id, entries: [['i', said]]});
    expect(dictionary.lexicon.get('i')).toEqual(said);
    expect(onUpdate).toHaveBeenCalledOnce();
    dictionary.request(['i']);
    expect(worker.sent).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it.each([
    ['a failed load', (w: FakeWorker) => w.reply({failed: true})],
    ['a broken worker', (w: FakeWorker) => w.dispatchEvent(new Event('error'))],
  ])('guesses waiting and later words after %s', async (_, breakWorker) => {
    const {worker, onUpdate, onError, dictionary} = setup();
    dictionary.request(['yellow']);
    breakWorker(worker);
    breakWorker(worker);
    expect(onError).toHaveBeenCalledOnce();
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(dictionary.lexicon.get('yellow')).toEqual(guess('yellow'));

    dictionary.request(['moon', '24', '12345']);
    expect(onUpdate).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    for (const word of ['moon', '24', '12345']) {
      expect(dictionary.lexicon.get(word)?.source).toBe('guess');
    }
    expect(worker.sent).toHaveLength(1);
  });

  it('stays silent once disposed', () => {
    const {worker, onUpdate, onError, dictionary} = setup();
    dictionary.request(['i']);
    dictionary.dispose();
    worker.reply({id: 1, entries: [['i', said]]});
    worker.reply({failed: true});
    dictionary.request(['you']);
    expect(worker.terminate).toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(worker.sent).toHaveLength(1);
  });
});

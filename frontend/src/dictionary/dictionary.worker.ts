import {parseDictionary, pronounce} from '../analysis';
import {fetchDictionary} from '../api/dictionary';
import type {DictionaryMessage, DictionaryRequest} from './protocol';

const loading = fetchDictionary().then(parseDictionary);

function send(message: DictionaryMessage) {
  self.postMessage(message);
}

loading.catch((error: unknown) => {
  console.error(error);
  send({failed: true});
});

self.addEventListener('message', (event: MessageEvent<DictionaryRequest>) => {
  const {id, words} = event.data;
  loading.then(
    dictionary =>
      send({
        id,
        entries: words.map(word => [word, pronounce(word, dictionary)]),
      }),
    () => {},
  );
});

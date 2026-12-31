import dictionaryUrl from '../assets/cmudict.txt.gz?url';
import {createSlicer} from '../dictionary/slices';

const ENTRY = /^\S+(?: [A-Z]+[0-2]?)+\n/;

/** Fetches the unzipped text of the pronouncing dictionary. */
export async function fetchDictionary(): Promise<string> {
  const res = await fetch(dictionaryUrl);
  if (!res.ok) throw new Error(`dictionary: HTTP ${res.status}`);
  const text = await unzip(await res.blob());
  // A missing asset can come back as the app's index.html with status 200.
  if (!ENTRY.test(text)) throw new Error('dictionary: not a dictionary');
  return text;
}

// Vite's dev server sends .gz files with Content-Encoding, so the browser may
// have unzipped it already.
async function unzip(blob: Blob): Promise<string> {
  const [first, second] = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (first !== 0x1f || second !== 0x8b) return blob.text();
  const stream = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  return readText(stream);
}

// Decodes in slices: Response.text() holds the main thread for over 5 ms.
async function readText(stream: ReadableStream<BufferSource>): Promise<string> {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  const yieldIfDue = createSlicer();
  let text = '';
  for (;;) {
    const {done, value} = await reader.read();
    if (done) return text;
    text += value;
    await yieldIfDue();
  }
}

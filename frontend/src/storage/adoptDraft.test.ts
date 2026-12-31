import {beforeEach, describe, expect, it} from 'vitest';
import {FakeServer} from '../test/fakeServer';
import {adoptDraft} from './adoptDraft';
import type {Draft} from './draft';
import type {HeldText} from './heldText';

let server: FakeServer;

function draft() {
  return JSON.parse(localStorage.getItem('lilt:draft') ?? 'null') as Draft;
}

function write(content: string) {
  const value = {v: 1, title: '', content, scratchpad: '', updatedAt: 'x'};
  localStorage.setItem('lilt:draft', JSON.stringify(value));
}

function adopt() {
  return adoptDraft({userId: 1, flush: () => true});
}

beforeEach(() => {
  localStorage.clear();
  server = new FakeServer();
});

describe('adoptDraft', () => {
  it('stores the key first and clears the draft last', async () => {
    write('one');
    const adopting = adopt();
    expect(draft().clientKey).toBe(server.requests[0]?.body.clientKey);
    expect(draft().content).toBe('one');
    expect(await adopting).toMatchObject({id: 1, content: 'one'});
    expect(draft()).toBeNull();
  });

  it('leaves a blank draft alone', async () => {
    write(' \n');
    expect(await adopt()).toBeNull();
    expect(server.requests).toHaveLength(0);
  });

  it('keeps the draft when the create fails, and makes only one', async () => {
    write('one');
    server.next('lost response');
    await expect(adopt()).rejects.toThrow();
    expect(draft().content).toBe('one');
    expect(await adopt()).toMatchObject({id: 1});
    expect(server.documents.size).toBe(1);
    expect(draft()).toBeNull();
  });

  it('keeps a draft that the server refuses', async () => {
    write('one');
    server.next({status: 422, message: 'content is over 200000 bytes'});
    await expect(adopt()).rejects.toThrow('content is over 200000 bytes');
    expect(draft().content).toBe('one');
  });

  it('takes along what is typed during the create', async () => {
    write('one');
    const adopting = adopt();
    write('one two');
    expect(await adopting).toMatchObject({id: 1, content: 'one'});
    const held = JSON.parse(localStorage.getItem('lilt:doc:1')!) as HeldText;
    expect(held).toMatchObject({content: 'one two', userId: 1, revision: 1});
    expect(draft()).toBeNull();
  });

  it('never writes over what another tab holds for the document', async () => {
    write('one');
    const adopting = adopt();
    write('one two');
    const other = {v: 1, userId: 1, title: '', content: 'from the other tab'};
    const more = {scratchpad: '', revision: 1, grewFrom: []};
    localStorage.setItem('lilt:doc:1', JSON.stringify({...other, ...more}));
    expect(await adopting).toMatchObject({id: 2, content: 'one two'});
    expect(localStorage.getItem('lilt:doc:1')).toContain('from the other tab');
    expect(draft()).toBeNull();
  });

  it('keeps the draft when the last change could not be stored', async () => {
    write('one');
    let stored = true;
    const adopting = adoptDraft({userId: 1, flush: () => stored});
    stored = false;
    await expect(adopting).rejects.toThrow();
    expect(draft().content).toBe('one');
  });
});

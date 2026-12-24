import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { Note } from '../src/features/notes/note.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

const missingId = '0123456789abcdef01234567';
let server;
let ann;
let bob;

beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  [ann, bob] = await Promise.all([registeredAgent(server.app), registeredAgent(server.app)]);
});

async function addNote({ agent }, changes) {
  const note = { title: 'Graphs', text: 'BFS uses a queue', ...changes };
  return (await agent.post('/api/notes').send(note).expect(201)).body.note;
}
const list = async ({ agent }, query = '') => (await agent.get(`/api/notes${query}`).expect(200)).body;
const titles = async (person, query) => (await list(person, query)).notes.map(({ title }) => title);

const routesWithId = (id) => [
  ['get', `/api/notes/${id}`],
  ['patch', `/api/notes/${id}`, { title: 'Taken over' }],
  ['delete', `/api/notes/${id}`],
];

describe('who may do what', () => {
  test('every route needs a login', async () => {
    const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
    for (const [method, address, body] of [
      ['get', '/api/notes'],
      ['post', '/api/notes', { title: 'T', text: '' }],
      ...routesWithId(missingId),
    ]) {
      expect((await visitor[method](address).send(body)).status, address).toBe(401);
    }
  });

  test("someone else's note, shared or not, is not found here and stays as it is", async () => {
    const note = await addNote(ann, { shared: true });
    for (const [method, address, body] of routesWithId(note.id)) {
      expect((await bob.agent[method](address).send(body)).status).toBe(404);
    }
    expect(await list(bob)).toEqual({ notes: [], count: 0 });
    expect((await ann.agent.get(`/api/notes/${note.id}`)).body.note).toEqual(note);
  });
});

describe('notes', () => {
  test('are private until shared', async () => {
    const note = await addNote(ann);
    expect(note).toMatchObject({ title: 'Graphs', text: 'BFS uses a queue', shared: false });

    await ann.agent.patch(`/api/notes/${note.id}`).send({ shared: true }).expect(200);

    const saved = (await ann.agent.get(`/api/notes/${note.id}`)).body.note;
    expect(saved).toMatchObject({ title: 'Graphs', text: 'BFS uses a queue', shared: true });
  });

  test('are listed with the last edited first; sharing is not an edit', async () => {
    const first = await addNote(ann, { title: 'First' });
    await addNote(ann, { title: 'Second' });
    const third = await addNote(ann, { title: 'Third' });

    await ann.agent.patch(`/api/notes/${first.id}`).send({ text: 'New' }).expect(200);
    await ann.agent.patch(`/api/notes/${third.id}`).send({ shared: true }).expect(200);

    expect(await titles(ann)).toEqual(['First', 'Third', 'Second']);
  });

  test('are listed with only the start of a long text', async () => {
    await addNote(ann, { text: 'a'.repeat(5000) });

    const { notes } = await list(ann);

    expect(notes[0].excerpt).toHaveLength(200);
    expect(notes[0].text).toBeUndefined();
  });

  test('come 50 at a time', async () => {
    const owner = ann.account.id;
    const at = (minutes) => new Date(Date.UTC(2026, 0, 1, 0, minutes));
    await Note.insertMany(
      Array.from({ length: 60 }, (_, i) => ({ owner, title: `N${i}`, text: '', editedAt: at(i) })),
    );

    const start = await list(ann);
    const more = await list(ann, '?skip=50');

    expect(start.count).toBe(60);
    expect(start.notes).toHaveLength(50);
    expect(more.notes.map(({ title }) => title)).toEqual(
      Array.from({ length: 10 }, (_, i) => `N${9 - i}`),
    );
  });

  test('can be searched in title and text, taking the words as they are', async () => {
    await addNote(ann, { title: 'Graph Theory', text: 'edges' });
    await addNote(ann, { title: 'Costs', text: 'x.y (a+b) 100%' });
    await addNote(bob, { title: 'Graph of Bob' });

    expect(await titles(ann, '?search=graph')).toEqual(['Graph Theory']);
    expect(await titles(ann, `?search=${encodeURIComponent('(a+b)')}`)).toEqual(['Costs']);
    expect(await titles(ann, '?search=.*')).toEqual([]);
    expect(await titles(ann, '?search=gra%00ph')).toEqual(['Graph Theory']);
    expect(await titles(ann, '?search[$ne]=x')).toHaveLength(2);
  });

  test('keep line breaks and may have an empty text', async () => {
    const note = await addNote(ann, { title: '  My   title ', text: 'a\r\n\r\n  b ' });
    expect(note).toMatchObject({ title: 'My title', text: 'a\n\n  b ' });
    expect((await addNote(ann, { text: '' })).text).toBe('');
  });

  test.each([
    ['title', ' '],
    ['title', 'a'.repeat(101)],
    ['text', 'a'.repeat(20_001)],
    ['text', 7],
    ['shared', 'yes'],
  ])('refuse a bad %s', async (field, value) => {
    const res = await ann.agent.post('/api/notes').send({ title: 'T', text: '', [field]: value });
    expect(res.status).toBe(400);
    expect(res.body.error.fields[field]).toBeTruthy();
  });

  test('a full text in a script that needs more bytes fits', async () => {
    await addNote(ann, { text: 'ক'.repeat(20_000) });
  });

  test('an empty change is refused', async () => {
    const note = await addNote(ann);
    await ann.agent.patch(`/api/notes/${note.id}`).send({ owner: bob.account.id }).expect(400);
  });

  test('stop at 1,000', async () => {
    const note = { owner: ann.account.id, title: 'N', text: '' };
    await Note.insertMany(Array.from({ length: 1000 }, () => note));
    const res = await ann.agent.post('/api/notes').send({ title: 'T', text: '' });
    expect(res.body.error.code).toBe('too_many_notes');
  });

  test('can be deleted, and go with the account', async () => {
    const note = await addNote(ann);
    await addNote(ann);
    await addNote(bob);
    await ann.agent.delete(`/api/notes/${note.id}`).expect(204);
    expect(await list(ann)).toMatchObject({ count: 1 });

    const { displayName } = ann.account;
    await ann.agent.delete('/api/account').send({ displayName, password: ann.password }).expect(204);
    expect(await Note.countDocuments()).toBe(1);
  });
});

import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { Card } from '../src/features/flashcards/card.model.js';
import { PointDay, PointEvent } from '../src/features/points/points.model.js';
import { awardPoints } from '../src/features/points/points.service.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let ann;
beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T10:00:00Z') });
  ann = await registeredAgent(server.app, { timeZone: 'UTC' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const total = async () => (await ann.agent.get('/api/account').expect(200)).body.account.points;
const post = async (address, body) => (await ann.agent.post(address).send(body)).body;
const addNote = () => post('/api/notes', { title: 'T', text: '' });

test('a note earns 1 point, up to 5 a day, and the last one is named', async () => {
  expect((await addNote()).earned).toEqual({ action: 'note', points: 1, total: 1, isLast: false });
  for (let i = 0; i < 3; i++) await addNote();
  expect((await addNote()).earned).toMatchObject({ total: 5, isLast: true });
  const sixth = await addNote();
  expect(sixth.note).toBeTruthy();
  expect(sixth.earned).toBeNull();
  expect(await total()).toBe(5);

  vi.setSystemTime(new Date('2027-01-06T00:00:00Z'));
  expect((await addNote()).earned).toMatchObject({ points: 1, total: 6 });
});

test('an event earns 3 points, up to 9 a day', async () => {
  const add = () => post('/api/events', { title: 'E', day: '2027-01-05' });
  const earned = [];
  for (let i = 0; i < 4; i++) earned.push((await add()).earned?.points ?? 0);
  expect(earned).toEqual([3, 3, 3, 0]);
  expect(await total()).toBe(9);
});

test('a card earns once a day, whatever is undone, and up to 30 a day', async () => {
  const { deck } = await post('/api/decks', { name: 'D' });
  const { card } = await post(`/api/decks/${deck.id}/cards`, { front: 'Q', back: 'A' });
  const rate = () => post(`/api/cards/${card.id}/review`, { choice: 'good' });
  const first = await rate();
  expect(first.earned).toMatchObject({ action: 'review', points: 1 });
  await post(`/api/cards/${card.id}/undo`, { ratingId: first.ratingId });
  expect((await rate()).earned).toBeNull();
  expect(await total()).toBe(1);

  const cards = await Card.insertMany(
    Array.from({ length: 31 }, () => ({ owner: ann.account.id, deck: deck.id, front: 'Q', back: 'A', dueDay: '2027-01-01' })),
  );
  for (const { id } of cards) await post(`/api/cards/${id}/review`, { choice: 'good' });
  expect(await total()).toBe(30);
});

test('many at the same moment never pass the limit', async () => {
  const user = await User.findById(ann.account.id);
  const earned = await Promise.all(Array.from({ length: 20 }, (_, i) => awardPoints(user, 'note', `n${i}`)));
  expect(earned.filter(Boolean)).toHaveLength(5);
  expect(await total()).toBe(5);
});

test('the same thing never earns twice', async () => {
  const user = await User.findById(ann.account.id);
  const earned = await Promise.all(Array.from({ length: 10 }, () => awardPoints(user, 'note', 'same')));
  expect(earned.filter(Boolean)).toHaveLength(1);
  expect(await total()).toBe(1);
});

test('deleting something does not take its points away', async () => {
  const { note } = await addNote();
  await ann.agent.delete(`/api/notes/${note.id}`).expect(204);
  expect(await total()).toBe(1);
});

test('trouble with the points does not spoil the note', async () => {
  vi.spyOn(PointEvent, 'create').mockRejectedValueOnce(new Error('trouble'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { note, earned } = await addNote();
  expect(note).toBeTruthy();
  expect(earned).toBeNull();
  expect(log).toHaveBeenCalled();
});

test('the records go with the account', async () => {
  await addNote();
  const { displayName } = ann.account;
  await ann.agent.delete('/api/account').send({ displayName, password: ann.password }).expect(204);
  expect(await PointEvent.countDocuments()).toBe(0);
  expect(await PointDay.countDocuments()).toBe(0);
});

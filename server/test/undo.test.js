import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { Card } from '../src/features/flashcards/card.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let ann;
let deck;
let card;

beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  ann = await registeredAgent(server.app);
  deck = (await ann.agent.post('/api/decks').send({ name: 'HTTP' })).body.deck;
  card = (await ann.agent.post(`/api/decks/${deck.id}/cards`).send({ front: '409?', back: 'Conflict' }))
    .body.card;
});

const saved = () => Card.findById(card.id).lean();
const rate = async (choice) =>
  (await ann.agent.post(`/api/cards/${card.id}/review`).send({ choice }).expect(200)).body.reviewCount;
const undo = (reviewCount, { agent } = ann) =>
  agent.post(`/api/cards/${card.id}/undo`).send({ reviewCount });

test.each(['again', 'hard', 'good', 'easy'])('undo of %s puts the card back exactly', async (choice) => {
  await Card.updateOne({ _id: card.id }, { ease: 1.9, intervalDays: 12, streak: 3, reviewCount: 5 });
  const before = await saved();

  const reviewCount = await rate(choice);
  expect(reviewCount).toBe(6);
  expect(await saved()).not.toEqual(before);
  await undo(reviewCount).expect(204);

  expect(await saved()).toEqual(before);
});

test('a missed card gets back the moment it was waiting for', async () => {
  const againAt = new Date(Date.now() - 1000);
  await Card.updateOne({ _id: card.id }, { againAt, reviewCount: 1 });

  await undo(await rate('good')).expect(204);

  expect((await saved()).againAt).toEqual(againAt);
});

test('a new card is new again', async () => {
  await undo(await rate('good')).expect(204);

  const { cards } = (await ann.agent.get(`/api/decks/${deck.id}`)).body;
  expect(cards[0]).toMatchObject({ isNew: true, isDue: true });
});

test('only the last rating can be undone', async () => {
  await Card.updateOne({ _id: card.id }, { reviewCount: 5 });
  const reviewCount = await rate('good');
  await undo(reviewCount).expect(204);
  const before = await saved();

  for (const count of [reviewCount, reviewCount - 1]) {
    const res = await undo(count);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('cannot_undo');
  }
  expect(await saved()).toEqual(before);
});

test('is refused when the card was rated again since', async () => {
  const first = await rate('good');
  await Card.updateOne({ _id: card.id }, { dueDay: '2000-01-01' });
  await rate('good');
  const before = await saved();

  await undo(first).expect(409);

  expect(await saved()).toEqual(before);
});

test('two undos at the same moment count once', async () => {
  const reviewCount = await rate('good');

  const results = await Promise.all([undo(reviewCount), undo(reviewCount)]);

  expect(results.map(({ status }) => status).sort()).toEqual([204, 409]);
  expect((await saved()).reviewCount).toBe(0);
});

test('keeps an edit made after the rating', async () => {
  const reviewCount = await rate('good');
  await ann.agent.patch(`/api/cards/${card.id}`).send({ front: 'New', back: 'Text' }).expect(200);

  await undo(reviewCount).expect(204);

  expect(await saved()).toMatchObject({ front: 'New', back: 'Text', reviewCount: 0 });
});

test("someone else's card is \"not found\", and a login is needed", async () => {
  const reviewCount = await rate('good');
  const before = await saved();
  const visitor = { agent: request.agent(server.app).set('Origin', server.config.appOrigin) };

  await undo(reviewCount, await registeredAgent(server.app)).expect(404);
  await undo(reviewCount, visitor).expect(401);

  expect(await saved()).toEqual(before);
});

test.each([undefined, '1', -1, 1.5])('refuses the count %j', async (count) => {
  await rate('good');

  const res = await undo(count);

  expect(res.status).toBe(400);
  expect(res.body.error.fields.reviewCount).toBeTruthy();
});

import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Card } from '../src/features/flashcards/card.model.js';
import { addDays } from '../src/shared/days.js';
import { registeredAgent, startTestApp } from './helpers.js';

const today = '2026-12-23';
const missingId = '0123456789abcdef01234567';
const minute = 60 * 1000;

let server;
let ann;
let deck;

beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  // Only Date is replaced, so the database and the requests still run normally.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T10:00:00Z`) });
  ann = await registeredAgent(server.app, { timeZone: 'UTC' });
  deck = await addDeck('Web development');
});
afterEach(() => vi.useRealTimers());

async function addDeck(name, { agent } = ann) {
  return (await agent.post('/api/decks').send({ name }).expect(201)).body.deck;
}

async function addCard(front = 'Front', to = deck, { agent } = ann) {
  const card = { front, back: `Back of ${front}` };
  return (await agent.post(`/api/decks/${to.id}/cards`).send(card).expect(201)).body.card;
}

const rate = (card, choice, { agent } = ann) =>
  agent.post(`/api/cards/${card.id}/review`).send({ choice });

async function reviews(query = '', { agent } = ann) {
  return (await agent.get(`/api/reviews${query}`).expect(200)).body;
}

const wait = (milliseconds) => vi.setSystemTime(Date.now() + milliseconds);

describe('the cards to review', () => {
  test('come with what each choice does', async () => {
    const card = await addCard('409?');

    expect(await reviews()).toEqual({
      cards: [
        {
          id: card.id,
          front: '409?',
          back: 'Back of 409?',
          deckName: 'Web development',
          comesBack: { again: '10 min', hard: '1 day', good: '1 day', easy: '4 days' },
        },
      ],
      dueCount: 1,
      againInSeconds: null,
    });
  });

  test('can be those of one deck', async () => {
    const other = await addDeck('Databases');
    await addCard('One');
    await addCard('Two', other);

    const all = await reviews();
    const one = await reviews(`?deck=${other.id}`);

    expect(all.cards.map(({ front, deckName }) => [front, deckName])).toEqual([
      ['One', 'Web development'],
      ['Two', 'Databases'],
    ]);
    expect(one.cards.map(({ front }) => front)).toEqual(['Two']);
    expect(one.dueCount).toBe(1);
  });

  test('start with the one that is due longest, at most 20 at a time', async () => {
    const cards = Array.from({ length: 25 }, (_, index) => ({
      owner: ann.account.id,
      deck: deck.id,
      front: String(index),
      back: 'Back',
      dueDay: addDays(today, -index),
    }));
    await Card.insertMany(cards);

    const { cards: listed, dueCount } = await reviews();

    expect(listed).toHaveLength(20);
    expect(listed[0].front).toBe('24');
    expect(dueCount).toBe(25);
  });

  test('are never someone else\'s', async () => {
    const bob = await registeredAgent(server.app);
    await addCard();
    // Waiting, which must not show either.
    await rate(await addCard('Missed'), 'again').expect(200);

    expect(await reviews('', bob)).toEqual({ cards: [], dueCount: 0, againInSeconds: null });
    await bob.agent.get(`/api/reviews?deck=${deck.id}`).expect(404);
  });

  test.each([missingId, 'nope', ''])('of the deck %j are "not found"', async (id) => {
    await ann.agent.get(`/api/reviews?deck=${id}`).expect(404);
  });

  test('need a login', async () => {
    const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);

    await visitor.get('/api/reviews').expect(401);
    await visitor.post(`/api/cards/${missingId}/review`).send({ choice: 'good' }).expect(401);
  });
});

describe('rating a card', () => {
  test('moves it and takes it out of the list', async () => {
    const card = await addCard();
    await addCard('Other');

    await rate(card, 'good').expect(200);

    expect(await Card.findById(card.id).lean()).toMatchObject({
      dueDay: addDays(today, 1),
      intervalDays: 1,
      streak: 1,
      reviewCount: 1,
    });
    expect((await reviews()).cards.map(({ front }) => front)).toEqual(['Other']);
  });

  test.each([
    ['hard', '12 days', 12],
    ['good', '25 days', 25],
    ['easy', '33 days', 33],
  ])('%s does what the button said', async (choice, label, days) => {
    const card = await addCard();
    await Card.updateOne({ _id: card.id }, { intervalDays: 10, streak: 3 });
    const [{ comesBack }] = (await reviews()).cards;

    await rate(card, choice).expect(200);

    expect(comesBack[choice]).toBe(label);
    expect((await Card.findById(card.id)).dueDay).toBe(addDays(today, days));
  });

  test('again hides it for ten minutes', async () => {
    const card = await addCard();

    await rate(card, 'again').expect(200);

    expect(await reviews()).toEqual({
      cards: [],
      dueCount: 0,
      againInSeconds: 600,
    });
    wait(10 * minute);
    expect((await reviews()).cards.map(({ id }) => id)).toEqual([card.id]);
  });

  test('twice at the same moment counts once', async () => {
    const card = await addCard();

    const results = await Promise.all([rate(card, 'good'), rate(card, 'easy')]);

    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(results.find(({ status }) => status === 409).body.error.code).toBe('not_due');
    expect((await Card.findById(card.id)).reviewCount).toBe(1);
  });

  test('is refused before it is due', async () => {
    const card = await addCard();
    await rate(card, 'good').expect(200);
    const before = await Card.findById(card.id).lean();

    const res = await rate(card, 'easy');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_due');
    expect(await Card.findById(card.id).lean()).toEqual(before);
  });

  test('is refused for someone else\'s card', async () => {
    const bob = await registeredAgent(server.app);
    const card = await addCard();

    await rate(card, 'good', bob).expect(404);

    expect((await Card.findById(card.id)).reviewCount).toBe(0);
  });

  test.each(['great', 1, null, undefined])('refuses the choice %j', async (choice) => {
    const res = await rate(await addCard(), choice);

    expect(res.status).toBe(400);
    expect(res.body.error.fields.choice).toBe('Choose Again, Hard, Good or Easy.');
  });

  test('follows the days of the person\'s time zone', async () => {
    const dhaka = await registeredAgent(server.app, { timeZone: 'Asia/Dhaka' });
    // Half past eleven in the evening of the 23rd in Dhaka.
    vi.setSystemTime(new Date('2026-12-23T17:30:00Z'));
    const card = await addCard('Front', await addDeck('Physics', dhaka), dhaka);

    await rate(card, 'good', dhaka).expect(200);

    wait(29 * minute);
    expect((await reviews('', dhaka)).dueCount).toBe(0);
    wait(minute);
    expect((await reviews('', dhaka)).dueCount).toBe(1);
  });
});

test('looking at cards never changes them', async () => {
  await addCard();
  const before = await Card.find().lean();

  await ann.agent.get('/api/decks').expect(200);
  await ann.agent.get(`/api/decks/${deck.id}`).expect(200);
  await reviews();
  await reviews(`?deck=${deck.id}`);

  expect(await Card.find().lean()).toEqual(before);
});

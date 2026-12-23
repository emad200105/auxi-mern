import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { Card } from '../src/features/flashcards/card.model.js';
import { Deck } from '../src/features/flashcards/deck.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

const missingId = '0123456789abcdef01234567';

let server;
let app;
let ann;
let bob;

beforeAll(async () => {
  server = await startTestApp();
  ({ app } = server);
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  [ann, bob] = await Promise.all([registeredAgent(app), registeredAgent(app)]);
});
afterEach(() => vi.restoreAllMocks());

async function addDeck({ agent }, name = 'Web development') {
  const res = await agent.post('/api/decks').send({ name }).expect(201);
  return res.body.deck;
}

async function addCard({ agent }, deck, card = { front: 'Front', back: 'Back' }) {
  const res = await agent.post(`/api/decks/${deck.id}/cards`).send(card).expect(201);
  return res.body.card;
}

const listDecks = async ({ agent }) => (await agent.get('/api/decks').expect(200)).body.decks;
const openDeck = async ({ agent }, deck) => (await agent.get(`/api/decks/${deck.id}`).expect(200)).body;

// Every route that takes an id: [method, address, body].
const routesWithIds = (deckId, cardId) => [
  ['get', `/api/decks/${deckId}`],
  ['patch', `/api/decks/${deckId}`, { name: 'Taken over' }],
  ['delete', `/api/decks/${deckId}`],
  ['post', `/api/decks/${deckId}/cards`, { front: 'Front', back: 'Back' }],
  ['post', `/api/decks/${deckId}/cards/many`, { cards: [{ front: 'Front', back: 'Back' }] }],
  ['patch', `/api/cards/${cardId}`, { front: 'Front', back: 'Back' }],
  ['delete', `/api/cards/${cardId}`],
];

describe('who may do what', () => {
  test('every route needs a login', async () => {
    const visitor = request.agent(app).set('Origin', server.config.appOrigin);
    const routes = [
      ['get', '/api/decks'],
      ['post', '/api/decks', { name: 'Mine' }],
      ...routesWithIds(missingId, missingId),
    ];

    for (const [method, address, body] of routes) {
      const res = await visitor[method](address).send(body);
      expect([method, address, res.status, res.body.error?.code]).toEqual([
        method,
        address,
        401,
        'not_logged_in',
      ]);
    }
  });

  test('someone else\'s decks and cards are "not found" and stay as they are', async () => {
    const deck = await addDeck(ann);
    const card = await addCard(ann, deck);
    const before = await openDeck(ann, deck);

    for (const [method, address, body] of routesWithIds(deck.id, card.id)) {
      const res = await bob.agent[method](address).send(body);
      expect([method, address, res.status, res.body.error?.code]).toEqual([
        method,
        address,
        404,
        'not_found',
      ]);
    }
    expect(await openDeck(ann, deck)).toEqual(before);
    expect(await Card.countDocuments()).toBe(1);
  });

  test.each([missingId, 'nope'])('the id %s is "not found"', async (id) => {
    for (const [method, address, body] of routesWithIds(id, id)) {
      const res = await ann.agent[method](address).send(body);
      expect([method, address, res.status]).toEqual([method, address, 404]);
    }
  });

  test('the list holds only your own decks', async () => {
    await addDeck(ann, 'Databases');
    await addDeck(bob, 'Biology');

    expect((await listDecks(ann)).map(({ name }) => name)).toEqual(['Databases']);
  });
});

describe('decks', () => {
  test('are listed oldest first, with their cards and due cards counted', async () => {
    const first = await addDeck(ann, 'Web development');
    const second = await addDeck(ann, 'Databases');
    const later = await addCard(ann, first);
    const missed = await addCard(ann, first);
    await addCard(ann, first);
    const { dueDay: today } = missed;
    await Card.updateOne({ _id: later.id }, { dueDay: '2999-01-01' });
    await Card.updateOne({ _id: missed.id }, { againAt: new Date(Date.now() + 60_000) });

    expect(await listDecks(ann)).toEqual([
      { id: first.id, name: 'Web development', cardCount: 3, dueCount: 1, nextDueDay: today },
      { id: second.id, name: 'Databases', cardCount: 0, dueCount: 0, nextDueDay: null },
    ]);
  });

  test('can be renamed', async () => {
    const deck = await addDeck(ann);

    const res = await ann.agent.patch(`/api/decks/${deck.id}`).send({ name: '  Web   basics ' });

    expect(res.body.deck.name).toBe('Web basics');
    expect((await listDecks(ann))[0].name).toBe('Web basics');
  });

  test.each(['', '   ', 'a'.repeat(61), null, 7])('refuses the name %j', async (name) => {
    const res = await ann.agent.post('/api/decks').send({ name });

    expect(res.status).toBe(400);
    expect(res.body.error.fields.name).toMatch(/^(Name your deck|Use at most 60 characters)\.$/);
  });

  test('deleting one deletes its cards and no others', async () => {
    const [gone, kept] = [await addDeck(ann), await addDeck(ann)];
    await addCard(ann, gone);
    const card = await addCard(ann, kept);

    await ann.agent.delete(`/api/decks/${gone.id}`).expect(204);

    expect((await listDecks(ann)).map(({ id }) => id)).toEqual([kept.id]);
    expect((await Card.find()).map(({ id }) => id)).toEqual([card.id]);
  });

  test('the 101st is refused', async () => {
    const decks = Array.from({ length: 100 }, () => ({ owner: ann.account.id, name: 'Deck' }));
    await Deck.insertMany(decks);

    const res = await ann.agent.post('/api/decks').send({ name: 'One more' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'too_many_decks',
      message: 'You can have up to 100 decks.',
    });
    await addDeck(bob);
  });
});

// The deck goes after the request has seen it, and before the cards are saved.
function deleteBeforeSaving(deck) {
  const insertMany = Card.insertMany.bind(Card);
  vi.spyOn(Card, 'insertMany').mockImplementationOnce(async (cards) => {
    await ann.agent.delete(`/api/decks/${deck.id}`).expect(204);
    return insertMany(cards);
  });
}

describe('cards', () => {
  test('are new and due immediately, newest first', async () => {
    const deck = await addDeck(ann);
    const first = await addCard(ann, deck, { front: 'One', back: '1' });
    const second = await addCard(ann, deck, { front: 'Two', back: '2' });

    const { deck: opened, cards } = await openDeck(ann, deck);

    expect(opened).toEqual({ id: deck.id, name: deck.name });
    expect(cards.map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(cards[1]).toMatchObject({ front: 'One', back: '1', isDue: true, isNew: true });
  });

  test('keep line breaks and spaces', async () => {
    const deck = await addDeck(ann);

    const card = await addCard(ann, deck, {
      front: '\n\n  if (ready) {\r\n    go();\r\n  }\n ',
      back: 'Runs  go',
    });

    expect(card.front).toBe('  if (ready) {\n    go();\n  }');
    expect(card.back).toBe('Runs  go');
  });

  test.each([
    ['front', ''],
    ['back', ' \n '],
    ['front', 'a'.repeat(1001)],
    ['back', { $ne: null }],
  ])('refuses a bad %s', async (field, value) => {
    const deck = await addDeck(ann);

    const res = await ann.agent
      .post(`/api/decks/${deck.id}/cards`)
      .send({ front: 'Front', back: 'Back', [field]: value });

    expect(res.status).toBe(400);
    expect(res.body.error.fields[field]).toMatch(/^(Write something|Use at most 1,000)/);
    expect(await Card.countDocuments()).toBe(0);
  });

  test('editing keeps the schedule', async () => {
    const card = await addCard(ann, await addDeck(ann));
    const schedule = {
      ease: 1.9,
      intervalDays: 12,
      streak: 3,
      dueDay: '2999-01-01',
      againAt: null,
      reviewCount: 5,
    };
    await Card.updateOne({ _id: card.id }, schedule);

    const res = await ann.agent.patch(`/api/cards/${card.id}`).send({ front: 'New', back: 'Text' });

    expect(res.body.card).toMatchObject({ front: 'New', back: 'Text', isDue: false, isNew: false });
    expect(await Card.findById(card.id).lean()).toMatchObject({ ...schedule, front: 'New' });
  });

  test('can be deleted', async () => {
    const deck = await addDeck(ann);
    const card = await addCard(ann, deck);

    await ann.agent.delete(`/api/cards/${card.id}`).expect(204);

    expect((await openDeck(ann, deck)).cards).toEqual([]);
  });

  test('ignore fields that are not asked for', async () => {
    const deck = await addDeck(ann);

    await addCard(ann, deck, {
      front: 'Front',
      back: 'Back',
      owner: bob.account.id,
      dueDay: '2999-01-01',
      ease: 99,
    });

    const card = await Card.findOne().lean();
    expect(String(card.owner)).toBe(ann.account.id);
    expect(card.ease).toBe(2.5);
    expect(card.dueDay < '2999-01-01').toBe(true);
  });

  test('one added while its deck is being deleted is not left behind', async () => {
    const deck = await addDeck(ann);
    deleteBeforeSaving(deck);

    const res = await ann.agent
      .post(`/api/decks/${deck.id}/cards`)
      .send({ front: 'Front', back: 'Back' });

    expect(res.status).toBe(404);
    expect(await Card.countDocuments()).toBe(0);
  });

  test('the 5,001st is refused', async () => {
    const deck = await addDeck(ann);
    const cards = Array.from({ length: 5000 }, () => ({
      owner: ann.account.id,
      deck: deck.id,
      front: 'Front',
      back: 'Back',
      dueDay: '2026-12-23',
    }));
    await Card.insertMany(cards);

    const res = await ann.agent
      .post(`/api/decks/${deck.id}/cards`)
      .send({ front: 'Front', back: 'Back' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'too_many_cards',
      message: 'You can have up to 5,000 cards.',
    });
  });
});

describe('many cards at once', () => {
  const some = (count, change = {}) =>
    Array.from({ length: count }, (_, index) => ({ front: `Q${index}`, back: 'Back', ...change }));
  const addMany = (deck, cards) => ann.agent.post(`/api/decks/${deck.id}/cards/many`).send({ cards });

  test('are all added, due now, and reviewed in the order they were sent', async () => {
    const deck = await addDeck(ann);

    const res = await addMany(deck, some(12)).expect(201);

    expect(res.body).toEqual({ addedCount: 12 });
    const { cards } = (await ann.agent.get('/api/reviews').expect(200)).body;
    expect(cards.map(({ front }) => front)).toEqual(some(12).map(({ front }) => front));
  });

  test('skip what the deck already has, so sending them twice is harmless', async () => {
    const deck = await addDeck(ann);
    const other = await addDeck(ann);
    await addCard(ann, other, { front: 'Q0', back: 'Back' });
    // Typed in the normal form, which keeps spaces in front.
    await addCard(ann, deck, { front: '  Q1', back: 'Back' });

    expect((await addMany(deck, some(3)).expect(201)).body).toEqual({ addedCount: 2 });
    expect((await addMany(deck, some(3)).expect(201)).body).toEqual({ addedCount: 0 });
    expect(await Card.countDocuments({ deck: deck.id })).toBe(3);
  });

  test('one bad card means none are saved', async () => {
    const deck = await addDeck(ann);

    const res = await addMany(deck, [...some(3), { front: 'Q', back: ' ' }]);

    expect(res.status).toBe(400);
    expect(res.body.error.fields['cards.3.back']).toBe('Write something here.');
    expect(await Card.countDocuments()).toBe(0);
  });

  test.each([
    ['none', []],
    ['101', some(101)],
    ['more than 20,000 characters', some(21, { back: 'a'.repeat(1000) })],
    ['something else', 'Q | A'],
  ])('refuses %s', async (_, cards) => {
    const res = await addMany(await addDeck(ann), cards);

    expect(res.status).toBe(400);
    expect(res.body.error.fields.cards).toMatch(/^(Add at least one card|Add at most)/);
    expect(await Card.countDocuments()).toBe(0);
  });

  test('takes 100 cards, and 20,000 characters in any script', async () => {
    const deck = await addDeck(ann);

    await addMany(deck, some(100, { front: 'ক'.repeat(100), back: 'খ'.repeat(100) })).expect(201);
  });

  test('refuses what would pass 5,000', async () => {
    const deck = await addDeck(ann);
    const card = { owner: ann.account.id, deck: deck.id, front: 'Q', back: 'A', dueDay: '2026-12-23' };
    await Card.insertMany(Array.from({ length: 4950 }, () => card));

    const res = await addMany(deck, some(51));

    expect(res.body.error.code).toBe('too_many_cards');
    expect(await Card.countDocuments()).toBe(4950);
    await addMany(deck, some(50)).expect(201);
  });

  test('a failure halfway leaves nothing behind', async () => {
    const deck = await addDeck(ann);
    const before = await addCard(ann, deck);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const insertMany = Card.insertMany.bind(Card);
    vi.spyOn(Card, 'insertMany').mockImplementationOnce(async (cards) => {
      await insertMany(cards.slice(0, 2));
      throw new Error('database trouble');
    });

    await addMany(deck, some(5)).expect(500);

    expect((await Card.find()).map(({ id }) => id)).toEqual([before.id]);
  });

  test('a deck deleted meanwhile leaves nothing behind', async () => {
    const deck = await addDeck(ann);
    deleteBeforeSaving(deck);

    await addMany(deck, some(3)).expect(404);

    expect(await Card.countDocuments()).toBe(0);
  });
});

test('deleting an account deletes its decks and cards, and nobody else\'s', async () => {
  await addCard(ann, await addDeck(ann));
  const bobsDeck = await addDeck(bob);
  await addCard(bob, bobsDeck);

  await ann.agent
    .delete('/api/account')
    .send({ displayName: ann.account.displayName, password: ann.password })
    .expect(204);

  expect((await Deck.find()).map(({ id }) => id)).toEqual([bobsDeck.id]);
  expect(await Card.countDocuments()).toBe(1);
});

import { dayIn } from '../../shared/days.js';
import { AppError } from '../../shared/errors.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { Card } from './card.model.js';
import { Deck } from './deck.model.js';
import { isDue, newSchedule } from './schedule.js';

const maxDecks = 100;
const maxCards = 5000;

// What "now" and "today" are for this person.
function momentFor(user) {
  const now = new Date();
  return { now, today: dayIn(user.timeZone, now) };
}

// The same rule as isDue in schedule.js, for the database.
const dueFilter = ({ now, today }) => ({
  dueDay: { $lte: today },
  againAt: { $not: { $gt: now } },
});

// Someone else's deck or card is missing too, so nobody can find out that it exists.
function found(item) {
  if (!item) throw new AppError(404, 'not_found', 'Not found');
  return item;
}

const toDeck = (deck) => ({ id: String(deck._id), name: deck.name });

function toCard(card, moment) {
  return {
    id: String(card._id),
    front: card.front,
    back: card.back,
    dueDay: card.dueDay,
    againAt: card.againAt,
    isDue: isDue(card, moment),
    isNew: card.reviewCount === 0,
  };
}

// Gives a Map from deck id to the number of its cards that match.
async function countByDeck(filter) {
  const groups = await Card.aggregate([
    { $match: filter },
    { $group: { _id: '$deck', count: { $sum: 1 } } },
  ]);
  return new Map(groups.map(({ _id, count }) => [String(_id), count]));
}

export async function listDecks(user) {
  const owner = user._id;
  const [decks, cards, dueCards] = await Promise.all([
    Deck.find({ owner }).sort({ createdAt: 1, _id: 1 }),
    countByDeck({ owner }),
    countByDeck({ owner, ...dueFilter(momentFor(user)) }),
  ]);
  return decks.map((deck) => ({
    ...toDeck(deck),
    cardCount: cards.get(deck.id) ?? 0,
    dueCount: dueCards.get(deck.id) ?? 0,
  }));
}

export async function addDeck(user, { name }) {
  if ((await Deck.countDocuments({ owner: user._id })) >= maxDecks) {
    throw new AppError(400, 'too_many_decks', `You can have up to ${maxDecks} decks.`);
  }
  return toDeck(await Deck.create({ owner: user._id, name }));
}

export async function openDeck(user, deckId) {
  const deck = found(await Deck.findOne({ _id: deckId, owner: user._id }));
  const cards = await Card.find({ owner: user._id, deck: deck._id }).sort({ createdAt: -1, _id: -1 });
  const moment = momentFor(user);
  return { deck: toDeck(deck), cards: cards.map((card) => toCard(card, moment)) };
}

export async function renameDeck(user, deckId, { name }) {
  const owned = { _id: deckId, owner: user._id };
  return toDeck(found(await Deck.findOneAndUpdate(owned, { name }, { returnDocument: 'after' })));
}

export async function deleteDeck(user, deckId) {
  // The deck goes first: see addCard.
  const deck = found(await Deck.findOneAndDelete({ _id: deckId, owner: user._id }));
  await Card.deleteMany({ owner: user._id, deck: deck._id });
}

export async function addCard(user, deckId, { front, back }) {
  const owner = user._id;
  const deck = found(await Deck.findOne({ _id: deckId, owner }));
  if ((await Card.countDocuments({ owner })) >= maxCards) {
    const message = `You can have up to ${maxCards.toLocaleString('en')} cards.`;
    throw new AppError(400, 'too_many_cards', message);
  }
  const moment = momentFor(user);
  const card = await Card.create({
    owner,
    deck: deck._id,
    front,
    back,
    ...newSchedule(moment.today),
  });
  // The deck may have been deleted meanwhile, after its cards were.
  if (!(await Deck.exists({ _id: deck._id }))) {
    await card.deleteOne();
    found(null);
  }
  return toCard(card, moment);
}

export async function editCard(user, cardId, { front, back }) {
  const owned = { _id: cardId, owner: user._id };
  const card = await Card.findOneAndUpdate(owned, { front, back }, { returnDocument: 'after' });
  return toCard(found(card), momentFor(user));
}

export async function deleteCard(user, cardId) {
  found(await Card.findOneAndDelete({ _id: cardId, owner: user._id }));
}

onAccountDelete('flashcards', async (owner) => {
  await Deck.deleteMany({ owner });
  await Card.deleteMany({ owner });
});

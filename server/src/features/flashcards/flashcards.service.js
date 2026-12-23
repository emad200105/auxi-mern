import { randomUUID } from 'node:crypto';
import { dayIn } from '../../shared/days.js';
import { AppError, found } from '../../shared/errors.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { awardPoints } from '../points/points.service.js';
import { Card } from './card.model.js';
import { Deck } from './deck.model.js';
import { againMinutes, choices, isDue, newSchedule, nextReview } from './schedule.js';

const maxDecks = 100;
const maxCards = 5000;
// How many cards a review gets at a time.
const reviewBatch = 20;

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

// Gives a Map from deck id to how many of its cards match, and the first day of those.
async function countByDeck(filter) {
  const groups = await Card.aggregate([
    { $match: filter },
    { $group: { _id: '$deck', count: { $sum: 1 }, firstDay: { $min: '$dueDay' } } },
  ]);
  return new Map(groups.map((group) => [String(group._id), group]));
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
    cardCount: cards.get(deck.id)?.count ?? 0,
    dueCount: dueCards.get(deck.id)?.count ?? 0,
    nextDueDay: cards.get(deck.id)?.firstDay ?? null,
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
  // The deck goes first: see saveCards.
  const deck = found(await Deck.findOneAndDelete({ _id: deckId, owner: user._id }));
  await Card.deleteMany({ owner: user._id, deck: deck._id });
}

// Saves all of the cards or none. Each is { front, back }.
async function saveCards(user, deckId, cards) {
  const owner = user._id;
  const deck = found(await Deck.findOne({ _id: deckId, owner }));
  if ((await Card.countDocuments({ owner })) + cards.length > maxCards) {
    const message = `You can have up to ${maxCards.toLocaleString('en')} cards.`;
    throw new AppError(400, 'too_many_cards', message);
  }
  const schedule = newSchedule(momentFor(user).today);
  // They get their ids here, so that a failure can take back exactly these cards.
  const newCards = cards.map((card) => new Card({ ...card, owner, deck: deck._id, ...schedule }));
  try {
    await Card.insertMany(newCards);
    // The deck may have been deleted meanwhile, after its cards were.
    found(await Deck.exists({ _id: deck._id, owner }));
  } catch (error) {
    await Card.deleteMany({ _id: { $in: newCards.map(({ _id }) => _id) }, owner });
    throw error;
  }
  return newCards;
}

export async function addCard(user, deckId, card) {
  const [saved] = await saveCards(user, deckId, [card]);
  return toCard(saved, momentFor(user));
}

// Spaces around the text do not make it another card.
const keyOf = ({ front, back }) => JSON.stringify([front.trim(), back.trim()]);

// Skips what the deck already has. If the answer to this gets lost, the person can simply
// send the same cards again.
export async function addManyCards(user, deckId, cards) {
  const owned = { _id: deckId, owner: user._id };
  const deck = found(await Deck.findOne(owned));
  const existing = await Card.find({ owner: user._id, deck: deck._id }, 'front back');
  const known = new Set(existing.map(keyOf));
  const newCards = cards.filter((card) => !known.has(keyOf(card)));
  return { addedCount: (await saveCards(user, deckId, newCards)).length };
}

export async function editCard(user, cardId, { front, back }) {
  const owned = { _id: cardId, owner: user._id };
  const card = await Card.findOneAndUpdate(owned, { front, back }, { returnDocument: 'after' });
  return toCard(found(card), momentFor(user));
}

export async function deleteCard(user, cardId) {
  found(await Card.findOneAndDelete({ _id: cardId, owner: user._id }));
}

const scheduleOf = ({ ease, intervalDays, streak, dueDay, againAt }) => ({
  ease,
  intervalDays,
  streak,
  dueDay,
  againAt,
});

// What each choice would do to this card, in words.
function comesBack(card, moment) {
  const inWords = (choice) => {
    if (choice === 'again') return `${againMinutes} min`;
    const { intervalDays } = nextReview(card, choice, moment);
    return intervalDays === 1 ? '1 day' : `${intervalDays} days`;
  };
  return Object.fromEntries(choices.map((choice) => [choice, inWords(choice)]));
}

// The cards that are due now, in one deck or in all of them.
export async function listReviews(user, deckId) {
  const moment = momentFor(user);
  const wanted = { owner: user._id };
  if (deckId !== undefined) {
    wanted.deck = found(await Deck.findOne({ _id: deckId, owner: user._id }))._id;
  }
  const due = { ...wanted, ...dueFilter(moment) };

  const [cards, dueCount, waiting] = await Promise.all([
    Card.find(due).sort({ dueDay: 1, createdAt: 1, _id: 1 }).limit(reviewBatch).populate('deck'),
    Card.countDocuments(due),
    Card.findOne({ ...wanted, againAt: { $gt: moment.now } }).sort({ againAt: 1 }),
  ]);
  return {
    // A deck that is being deleted can be gone before its cards are.
    cards: cards.filter((card) => card.deck).map((card) => ({
      id: String(card._id),
      front: card.front,
      back: card.back,
      deckName: card.deck.name,
      comesBack: comesBack(card, moment),
    })),
    dueCount,
    // Not a time, because the clock of the person's device can be wrong.
    againInSeconds: waiting && Math.ceil((waiting.againAt - moment.now) / 1000),
  };
}

export async function reviewCard(user, cardId, choice) {
  const owner = user._id;
  const moment = momentFor(user);
  const card = found(await Card.findOne({ _id: cardId, owner }));

  const ratingId = randomUUID();
  // Only saved if nobody rated the card since it was read, for example with a double
  // click, so one look at a card never counts twice.
  const rated =
    isDue(card, moment) &&
    (await Card.findOneAndUpdate(
      { _id: card._id, owner, reviewCount: card.reviewCount },
      {
        ...nextReview(card, choice, moment),
        ratingId,
        beforeRating: scheduleOf(card),
        $inc: { reviewCount: 1 },
      },
    ));
  if (!rated) throw new AppError(409, 'not_due', 'This card is not due yet.');
  // Once a day for each card, also if a rating is undone.
  const earned = await awardPoints(user, 'review', `${card._id} ${moment.today}`);
  return { ratingId, earned };
}

// `ratingId` is what the rating answered with. If it is no longer the card's, that rating
// was undone already or another one came after it.
export async function undoRating(user, cardId, ratingId) {
  const owner = user._id;
  const card = found(await Card.findOne({ _id: cardId, owner }));
  const undone =
    card.ratingId === ratingId &&
    (await Card.findOneAndUpdate(
      { _id: card._id, owner, ratingId },
      {
        ...scheduleOf(card.beforeRating),
        ratingId: null,
        beforeRating: null,
        $inc: { reviewCount: -1 },
      },
    ));
  if (!undone) throw new AppError(409, 'cannot_undo', 'This rating can no longer be undone.');
}

onAccountDelete('flashcards', async (owner) => {
  await Deck.deleteMany({ owner });
  await Card.deleteMany({ owner });
});

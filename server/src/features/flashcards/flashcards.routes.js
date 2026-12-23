import { Router } from 'express';
import { requireUser } from '../../shared/requireUser.js';
import { validateBody } from '../../shared/validate.js';
import { cardSchema, deckSchema, manyCardsSchema, reviewSchema, undoSchema } from './flashcards.schemas.js';
import {
  addCard,
  addManyCards,
  addDeck,
  deleteCard,
  deleteDeck,
  editCard,
  listDecks,
  listReviews,
  openDeck,
  renameDeck,
  reviewCard,
  undoRating,
} from './flashcards.service.js';

export function flashcardRoutes() {
  const router = Router();
  router.use(['/decks', '/cards', '/reviews'], requireUser);

  router.get('/decks', async (req, res) => {
    res.json({ decks: await listDecks(req.user) });
  });

  router.post('/decks', validateBody(deckSchema), async (req, res) => {
    res.status(201).json({ deck: await addDeck(req.user, req.body) });
  });

  router.get('/decks/:id', async (req, res) => {
    res.json(await openDeck(req.user, req.params.id));
  });

  router.patch('/decks/:id', validateBody(deckSchema), async (req, res) => {
    res.json({ deck: await renameDeck(req.user, req.params.id, req.body) });
  });

  router.delete('/decks/:id', async (req, res) => {
    await deleteDeck(req.user, req.params.id);
    res.status(204).end();
  });

  router.post('/decks/:id/cards', validateBody(cardSchema), async (req, res) => {
    res.status(201).json({ card: await addCard(req.user, req.params.id, req.body) });
  });

  router.post('/decks/:id/cards/many', validateBody(manyCardsSchema), async (req, res) => {
    res.status(201).json(await addManyCards(req.user, req.params.id, req.body.cards));
  });

  router.patch('/cards/:id', validateBody(cardSchema), async (req, res) => {
    res.json({ card: await editCard(req.user, req.params.id, req.body) });
  });

  router.delete('/cards/:id', async (req, res) => {
    await deleteCard(req.user, req.params.id);
    res.status(204).end();
  });

  // `?deck=` limits it to one deck.
  router.get('/reviews', async (req, res) => {
    res.json(await listReviews(req.user, req.query.deck));
  });

  router.post('/cards/:id/review', validateBody(reviewSchema), async (req, res) => {
    res.json(await reviewCard(req.user, req.params.id, req.body.choice));
  });

  router.post('/cards/:id/undo', validateBody(undoSchema), async (req, res) => {
    await undoRating(req.user, req.params.id, req.body.reviewCount);
    res.status(204).end();
  });

  return router;
}

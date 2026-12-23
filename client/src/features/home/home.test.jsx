import { screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const deck = (changes) => ({
  id: 'd1',
  name: 'Web development',
  cardCount: 3,
  dueCount: 0,
  nextDueDay: '2099-03-05',
  ...changes,
});

async function openHome(decks, answers) {
  fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/decks': decks === offline ? offline : reply(200, { decks }),
    ...answers,
  });
  renderApp('/');
  await screen.findByRole('heading', { level: 1, name: 'Hello, Sam' });
}

const region = async (name) => within(await screen.findByRole('region', { name }));

test('cards that are due: how many, from which decks, and the first one', async () => {
  const card = { id: 'c1', front: 'What does 409 mean?', back: 'Conflict', deckName: 'HTTP', comesBack: {} };
  await openHome(
    [deck({ dueCount: 4 }), deck({ id: 'd2', name: 'Databases', dueCount: 1 }), deck({ id: 'd3', name: 'Art' })],
    { 'GET /api/reviews': reply(200, { cards: [card], dueCount: 5, againInSeconds: null }) },
  );

  const due = await region('5 cards to review today');
  expect(due.getByText('Web development, Databases')).toBeInTheDocument();
  expect(due.getByRole('link', { name: 'Start review' })).toHaveAttribute('href', '/flashcards/review');
  expect(await due.findByText('What does 409 mean?')).toBeInTheDocument();
  expect(due.queryByText('Conflict')).not.toBeInTheDocument();
});

test('no decks yet: invites to make one', async () => {
  await openHome([]);

  const first = await region('Make your first deck');
  expect(first.getByRole('link', { name: 'Go to flashcards' })).toHaveAttribute('href', '/flashcards');
});

test('nothing due: says when the next card comes back', async () => {
  await openHome([deck({ nextDueDay: '2099-04-01' }), deck(), deck({ nextDueDay: null })]);

  const clear = await region('Your desk is clear');
  expect(clear.getByText('Your next card comes back on Mar 5, 2099.')).toBeInTheDocument();
});

test('only missed cards are waiting: they come back soon', async () => {
  await openHome([deck({ nextDueDay: '2020-01-01' })]);

  const clear = await region('Your desk is clear');
  expect(clear.getByText('A card you missed comes back in a few minutes.')).toBeInTheDocument();
});

test('decks without cards: invites to add some', async () => {
  await openHome([deck({ cardCount: 0, nextDueDay: null })]);

  const clear = await region('Your desk is clear');
  expect(clear.getByText('Your decks have no cards yet.')).toBeInTheDocument();
});

test('still opens when the cards cannot be loaded', async () => {
  await openHome(offline);

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});

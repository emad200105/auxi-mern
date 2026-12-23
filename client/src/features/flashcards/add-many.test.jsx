import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { failure, fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const deck = { id: 'd1', name: 'HTTP' };
const saved = (front, back) => ({
  id: front,
  front,
  back,
  dueDay: '2026-12-23',
  againAt: null,
  isDue: true,
  isNew: true,
});
const deckWith = (...cards) => reply(200, { deck, cards });
const list = '409 | Conflict\n404 | Not found\n201 | Created';
const path = 'POST /api/decks/d1/cards/many';

const button = (name) => screen.getByRole('button', { name });
const textBox = () => screen.getByLabelText('Cards, one per line');
const type = (text) => fireEvent.change(textBox(), { target: { value: text } });

async function openAddMany(answers) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/decks/d1': deckWith(),
    ...answers,
  });
  const app = renderApp('/flashcards/d1/add');
  await screen.findByLabelText('Cards, one per line');
  return { ...server, ...app };
}

test('shows the cards first, then adds them and opens the deck', async () => {
  const { address, requests } = await openAddMany({ [path]: reply(201, { addedCount: 3 }) });
  expect(button('Add cards')).toBeDisabled();

  type(list);
  const preview = within(screen.getByRole('list', { name: 'Preview' }));
  expect(preview.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    '409Conflict',
    '404Not found',
    '201Created',
  ]);
  await userEvent.click(button('Add 3 cards'));

  await screen.findByRole('heading', { level: 1, name: 'HTTP' });
  expect(address()).toBe('/flashcards/d1');
  expect(screen.getByText('3 cards added.', { selector: 'main *' })).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body.cards).toEqual([
    { front: '409', back: 'Conflict' },
    { front: '404', back: 'Not found' },
    { front: '201', back: 'Created' },
  ]);
});

test('names each line with a problem, and adds nothing until they are fixed', async () => {
  await openAddMany();

  type('409 | Conflict\n404\n201 | Created\n500');

  const problems = within(screen.getByRole('list', { name: 'Problems' })).getAllByRole('listitem');
  expect(problems.map((item) => item.textContent)).toEqual([
    'Line 2: Put " | " or a Tab between the front and the back.',
    'Line 4: Put " | " or a Tab between the front and the back.',
  ]);
  expect(button('Add 2 cards')).toBeDisabled();

  type('409 | Conflict');
  expect(screen.queryByRole('list', { name: 'Problems' })).not.toBeInTheDocument();
  expect(button('Add 1 card')).toBeEnabled();
});

test('says what it skips', async () => {
  await openAddMany({ 'GET /api/decks/d1': deckWith(saved('409', 'Conflict')) });

  type('409 | Conflict\n404 | Not found');
  expect(screen.getByText('1 card is already there and will be skipped.')).toBeInTheDocument();
  expect(button('Add 1 card')).toBeEnabled();

  type('409 | Conflict');
  expect(button('Add cards')).toBeDisabled();
});

test('a failed save keeps the text, and trying again skips what did arrive', async () => {
  const { answers, requests } = await openAddMany({ [path]: offline });
  type(list);
  // Saved, but the answer got lost.
  answers['GET /api/decks/d1'] = deckWith(
    saved('409', 'Conflict'),
    saved('404', 'Not found'),
    saved('201', 'Created'),
  );

  await userEvent.click(button('Add 3 cards'));

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
  expect(textBox()).toHaveValue(list);
  expect(screen.getByText('3 cards are already there and will be skipped.')).toBeInTheDocument();
  expect(button('Add cards')).toBeDisabled();
  expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(1);
});

test('a deck deleted meanwhile says so and keeps the text', async () => {
  const missing = failure(404, 'not_found', 'Not found');
  const { answers } = await openAddMany({ [path]: missing });
  type(list);
  answers['GET /api/decks/d1'] = missing;

  await userEvent.click(button('Add 3 cards'));

  expect(await screen.findByRole('alert')).toHaveTextContent("This deck doesn't exist any more.");
  expect(textBox()).toHaveValue(list);
});

test('a long preview shows its start and how many more there are', async () => {
  await openAddMany();

  type(Array.from({ length: 25 }, (_, id) => `${id} | a`).join('\n'));

  expect(within(screen.getByRole('list', { name: 'Preview' })).getAllByRole('listitem')).toHaveLength(20);
  expect(screen.getByText('And 5 more.')).toBeInTheDocument();
});

test('is offered on the deck page', async () => {
  fakeServer({ 'GET /api/account': reply(200, { account: sam }), 'GET /api/decks/d1': deckWith() });
  renderApp('/flashcards/d1');

  await waitFor(() =>
    expect(screen.getByRole('link', { name: 'Add many at once' })).toHaveAttribute(
      'href',
      '/flashcards/d1/add',
    ),
  );
});

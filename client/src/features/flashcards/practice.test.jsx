import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { failure, fakeServer, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';
import { shuffled } from '../../lib/shuffled.js';

const deck = { id: 'd1', name: 'HTTP' };
const card = (id, isDue = true) => ({
  id: `c${id}`,
  front: `Q${id}`,
  back: `A${id}`,
  dueDay: '2099-01-01',
  againAt: null,
  isDue,
  isNew: false,
});
const cards = [card(1), card(2, false), card(3, false)];

const button = (name) => screen.getByRole('button', { name });
const inPage = (text) => screen.findByText(text, { selector: 'main *' });
const question = () => screen.getByText(/^Q\d$/).textContent;

async function openPractice(answer = reply(200, { deck, cards })) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/decks/d1': answer,
  });
  renderApp('/flashcards/d1/practice');
  await screen.findByRole('heading', { level: 1, name: 'Practice' });
  return server;
}

// Goes through the round; `knows(question)` decides. Gives the questions in order.
async function practise(count, knows) {
  const seen = [];
  for (let i = 0; i < count; i++) {
    await screen.findByText(/^Q\d$/);
    seen.push(question());
    await userEvent.keyboard(knows(question()) ? ' 2' : ' 1');
  }
  return seen;
}

describe('Practice', () => {
  test('goes through every card once, due or not, and tells nobody', async () => {
    const { requests } = await openPractice();
    expect(await screen.findByText("Practice doesn't change when cards come back.")).toBeInTheDocument();
    expect(screen.getByText('3 left')).toBeInTheDocument();

    const seen = await practise(3, () => true);

    expect(seen.sort()).toEqual(['Q1', 'Q2', 'Q3']);
    expect(await inPage('You knew all 3.')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
    expect(requests.every(({ method }) => method === 'GET')).toBe(true);
  });

  test('works with the buttons', async () => {
    await openPractice(reply(200, { deck, cards: [card(1)] }));
    await screen.findByText('Q1');
    expect(screen.queryByText('A1')).not.toBeInTheDocument();
    await userEvent.click(button('Show answer'));
    expect(screen.getByText('A1')).toHaveFocus();
    expect(button("Didn't know it")).toBeInTheDocument();

    await userEvent.click(button('Knew it'));

    expect(await inPage('You knew it.')).toBeInTheDocument();
  });

  test('offers the missed cards, then all of them again', async () => {
    await openPractice();
    await practise(3, (text) => text !== 'Q2');
    expect(await inPage('You knew 2 of 3.')).toBeInTheDocument();

    await userEvent.click(button('Practice the 1 you missed'));
    expect(await practise(1, () => true)).toEqual(['Q2']);
    expect(await inPage('You knew it.')).toBeInTheDocument();

    await userEvent.click(button('Practice all 3 again'));
    expect((await practise(3, () => false)).sort()).toEqual(['Q1', 'Q2', 'Q3']);
    expect(await inPage('You knew 0 of 3.')).toBeInTheDocument();
  });

  test.each([
    ['changes', reply(200, { deck, cards: [card(7), card(8)] })],
    ['is emptied', reply(200, { deck, cards: [] })],
    ['is deleted', failure(404, 'not_found', 'Not found')],
  ])('goes on as it was when the deck %s meanwhile', async (_, answer) => {
    const { answers, requests } = await openPractice();
    await practise(1, () => false);
    const before = question();
    const loads = () => requests.filter(({ path }) => path === '/api/decks/d1').length;
    answers['GET /api/decks/d1'] = answer;

    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await waitFor(() => expect(loads()).toBe(2));

    expect(question()).toBe(before);
    await practise(2, () => true);
    expect(await inPage('You knew 2 of 3.')).toBeInTheDocument();
  });

  test('of a deck without cards says so', async () => {
    await openPractice(reply(200, { deck, cards: [] }));

    expect(await screen.findByText('This deck has no cards yet.')).toBeInTheDocument();
  });

  test('starts once an empty deck gets its first cards', async () => {
    const { answers } = await openPractice(reply(200, { deck, cards: [] }));
    await screen.findByText('This deck has no cards yet.');
    answers['GET /api/decks/d1'] = reply(200, { deck, cards: [card(1)] });

    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));

    expect(await screen.findByText('Q1')).toBeInTheDocument();
  });

  test('of a deck that does not exist says so', async () => {
    await openPractice(failure(404, 'not_found', 'Not found'));

    expect(await screen.findByText("This deck doesn't exist any more.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All decks' })).toBeInTheDocument();
  });

  test('starts at the question when it is opened from the deck', async () => {
    fakeServer({
      'GET /api/account': reply(200, { account: sam }),
      'GET /api/decks/d1': reply(200, { deck, cards: [card(1)] }),
    });
    renderApp('/flashcards/d1');

    await userEvent.click(await screen.findByRole('link', { name: 'Practice' }));

    await waitFor(() => expect(screen.getByText('Q1')).toHaveFocus());
  });

  test('is offered on a deck that has cards', async () => {
    const { answers } = fakeServer({
      'GET /api/account': reply(200, { account: sam }),
      'GET /api/decks/d1': reply(200, { deck, cards }),
    });
    renderApp('/flashcards/d1');
    expect(await screen.findByRole('link', { name: 'Practice' })).toHaveAttribute(
      'href',
      '/flashcards/d1/practice',
    );

    answers['GET /api/decks/d1'] = reply(200, { deck, cards: [] });
    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Practice' })).not.toBeInTheDocument());
  });
});

describe('shuffled', () => {
  test('keeps every item and leaves the list it was given alone', () => {
    const list = [1, 2, 3, 4, 5];

    expect(shuffled(list).toSorted()).toEqual(list);
    expect(list).toEqual([1, 2, 3, 4, 5]);
  });

  test('can put any item anywhere', () => {
    const orders = new Set(Array.from({ length: 300 }, () => shuffled([1, 2, 3]).join('')));

    expect(orders.size).toBe(6);
  });
});

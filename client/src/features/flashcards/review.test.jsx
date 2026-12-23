import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { failure, fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const comesBack = { again: '10 min', hard: '1 day', good: '3 days', easy: '8 days' };
const card = (id) => ({ id, front: `Q${id}`, back: `A${id}`, deckName: 'HTTP', comesBack });
const batch = (cards, { dueCount = cards.length, againInSeconds = null } = {}) =>
  reply(200, { cards, dueCount, againInSeconds });
const saved = reply(200, { ratingId: 'r1' });

// The same words are also in the page's live region, outside <main>.
const inPage = (text) => screen.findByText(text, { selector: 'main *' });
const button = (name) => screen.getByRole('button', { name });

afterEach(() => vi.useRealTimers());

// `batches` are what the server gives each time the cards are loaded; the last one stays.
async function openReview(batches, answers, address = '/flashcards/review') {
  const path = address.startsWith('/flashcards/d1') ? '/api/reviews?deck=d1' : '/api/reviews';
  const left = [...batches];
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    [`GET ${path}`]: () => (left.length > 1 ? left.shift() : left[0]),
    ...answers,
  });
  const app = renderApp(address);
  await screen.findByRole('heading', { level: 1, name: 'Review' });
  const ratings = () =>
    server.requests.filter(({ method }) => method === 'POST').map(({ path: to, body }) => [to, body.choice]);
  return { ...server, ...app, ratings };
}

describe('Reviewing', () => {
  test('hides the answer and the choices until asked for', async () => {
    await openReview([batch([card(1), card(2)])]);

    expect(await screen.findByText('Q1')).toBeInTheDocument();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    expect(screen.getByText('HTTP')).toBeInTheDocument();
    expect(screen.queryByText('A1')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Good/ })).not.toBeInTheDocument();

    await userEvent.click(button('Show answer'));

    expect(screen.getByText('A1')).toBeInTheDocument();
    ['Again 10 min', 'Hard 1 day', 'Good 3 days', 'Easy 8 days'].forEach((name) =>
      expect(button(name)).toBeInTheDocument(),
    );
  });

  test('goes on to the next card, and to the next batch', async () => {
    const { ratings } = await openReview([batch([card(1)], { dueCount: 2 }), batch([card(2)]), batch([])], {
      'POST /api/cards/1/review': saved,
      'POST /api/cards/2/review': saved,
    });

    await screen.findByText('Q1');
    await userEvent.click(button('Show answer'));
    await userEvent.click(button(/^Good/));
    expect(await screen.findByText('Q2')).toBeInTheDocument();
    expect(screen.queryByText('A2')).not.toBeInTheDocument();
    await userEvent.click(button('Show answer'));
    await userEvent.click(button(/^Easy/));

    expect(await inPage('Done for now. You reviewed 2 cards.')).toBeInTheDocument();
    expect(ratings()).toEqual([
      ['/api/cards/1/review', 'good'],
      ['/api/cards/2/review', 'easy'],
    ]);
  });

  test('of one deck asks for that deck and leads back to it', async () => {
    await openReview([batch([card(1)])], {}, '/flashcards/d1/review');

    expect(await screen.findByText('Q1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the deck' })).toHaveAttribute(
      'href',
      '/flashcards/d1',
    );
  });

  test('with nothing due says so and leads back', async () => {
    await openReview([batch([])]);

    expect(await screen.findByText('Nothing is due right now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All decks' })).toHaveAttribute('href', '/flashcards');
  });

  test('of a deck that was deleted says so', async () => {
    const missing = failure(404, 'not_found', 'Not found');
    await openReview([missing], {}, '/flashcards/d1/review');

    expect(await screen.findByText("This deck doesn't exist any more.")).toBeInTheDocument();
  });

  test('keeps the card on screen when the tab is shown again', async () => {
    const { requests } = await openReview([batch([card(1)]), batch([card(2)])]);
    await screen.findByText('Q1');

    await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    await waitFor(() =>
      expect(requests.filter(({ path }) => path === '/api/account').length).toBeGreaterThan(1),
    );

    expect(screen.getByText('Q1')).toBeInTheDocument();
    expect(requests.filter(({ path }) => path === '/api/reviews')).toHaveLength(1);
  });

  test('left while the last rating saves starts with a new list next time', async () => {
    let answer;
    const { requests } = await openReview([batch([card(1)]), batch([card(2)])], {
      'POST /api/cards/1/review': () => new Promise((resolve) => (answer = resolve)),
    });
    await screen.findByText('Q1');
    await userEvent.keyboard(' 3');
    await userEvent.click(screen.getByRole('link', { name: 'All decks' }));
    await screen.findByRole('heading', { level: 1, name: 'Flashcards' });
    // Gone from the cache, as it is after leaving.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    await act(async () => answer(saved));
    const loads = () => requests.filter(({ path }) => path === '/api/reviews').length;

    expect(loads()).toBe(1);
  });

  test('ends with the focus on the page', async () => {
    await openReview([batch([card(1)]), batch([])], { 'POST /api/cards/1/review': saved });
    await screen.findByText('Q1');
    await userEvent.keyboard(' ');
    await userEvent.click(button(/^Good/));

    await inPage('Done for now. You reviewed 1 card.');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  test('moves the focus to the question and to the answer', async () => {
    await openReview([batch([card(1)])]);

    await waitFor(() => expect(document.activeElement).toHaveTextContent('Q1'));
    await userEvent.click(button('Show answer'));
    expect(document.activeElement).toHaveTextContent('A1');
  });
});

describe('With the keyboard', () => {
  test('Space shows the answer and 1 to 4 choose', async () => {
    const { ratings } = await openReview([batch([1, 2, 3, 4].map(card)), batch([])], {
      'POST /api/cards/1/review': saved,
      'POST /api/cards/2/review': saved,
      'POST /api/cards/3/review': saved,
      'POST /api/cards/4/review': saved,
    });

    for (const key of ['1', '2', '3', '4']) {
      await screen.findByText(`Q${key}`);
      await userEvent.keyboard(' ');
      expect(screen.getByText(`A${key}`)).toBeInTheDocument();
      await userEvent.keyboard(key);
    }

    await inPage('Done for now. You reviewed 4 cards.');
    expect(ratings().map(([, choice]) => choice)).toEqual(['again', 'hard', 'good', 'easy']);
  });

  test('numbers do nothing before the answer shows, and a second Space rates nothing', async () => {
    const { ratings } = await openReview([batch([card(1)])], { 'POST /api/cards/1/review': saved });
    await screen.findByText('Q1');

    await userEvent.keyboard('3');
    expect(screen.queryByText('A1')).not.toBeInTheDocument();
    await userEvent.keyboard('  ');

    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(ratings()).toEqual([]);
  });

  test('holding a key, or using it with Ctrl, rates nothing', async () => {
    const { ratings } = await openReview([batch([card(1)])], { 'POST /api/cards/1/review': saved });
    await screen.findByText('Q1');
    await userEvent.keyboard(' ');

    fireEvent.keyDown(document.body, { key: '3', repeat: true });
    fireEvent.keyDown(document.body, { key: '3', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: '3', metaKey: true });
    fireEvent.keyDown(document.body, { key: '3', altKey: true });

    expect(ratings()).toEqual([]);
  });

  test('pressing twice quickly rates one card', async () => {
    let answer;
    const { ratings } = await openReview([batch([card(1), card(2)], { dueCount: 30 })], {
      'POST /api/cards/1/review': () => new Promise((resolve) => (answer = resolve)),
    });
    await screen.findByText('Q1');
    expect(screen.getByText('30 left')).toBeInTheDocument();
    await userEvent.keyboard(' 33');
    expect(screen.getByText('A1')).toBeInTheDocument();
    await act(async () => answer(saved));

    await screen.findByText('Q2');
    expect(screen.getByText('29 left')).toBeInTheDocument();
    expect(ratings()).toHaveLength(1);
  });

  test('works on a keyboard that types other digits', async () => {
    const { ratings } = await openReview([batch([card(1)])], { 'POST /api/cards/1/review': saved });
    await screen.findByText('Q1');
    await userEvent.keyboard(' ');

    fireEvent.keyDown(document.body, { key: '৩', code: 'Digit3' });

    await waitFor(() => expect(ratings()).toEqual([['/api/cards/1/review', 'good']]));
  });
});

describe('When something goes wrong', () => {
  test('a rating that fails keeps the card, and can be repeated', async () => {
    const { answers } = await openReview([batch([card(1)]), batch([])], {
      'POST /api/cards/1/review': offline,
    });
    await screen.findByText('Q1');
    await userEvent.click(button('Show answer'));
    await userEvent.click(button(/^Good/));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
    expect(screen.getByText('A1')).toBeInTheDocument();

    answers['POST /api/cards/1/review'] = saved;
    await userEvent.click(button(/^Good/));
    expect(await inPage('Done for now. You reviewed 1 card.')).toBeInTheDocument();
  });

  test.each([
    ['rated', failure(409, 'not_due', 'This card is not due yet.')],
    ['deleted', failure(404, 'not_found', 'Not found')],
  ])('a card already %s in another tab is skipped', async (_, answer) => {
    await openReview([batch([card(1), card(2)]), batch([])], {
      'POST /api/cards/1/review': answer,
      'POST /api/cards/2/review': saved,
    });
    await screen.findByText('Q1');
    await userEvent.keyboard(' 3');

    expect(await screen.findByText('Q2')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // Skipped, so it is not among the reviewed cards.
    await userEvent.keyboard(' 3');
    expect(await inPage('Done for now. You reviewed 1 card.')).toBeInTheDocument();
  });

  test('a rating whose answer got lost still counts', async () => {
    const { answers } = await openReview([batch([card(1)]), batch([])], {
      'POST /api/cards/1/review': offline,
    });
    await screen.findByText('Q1');
    await userEvent.keyboard(' 1');
    await screen.findByRole('alert');

    // The server did save it, so the card is no longer due.
    answers['POST /api/cards/1/review'] = failure(409, 'not_due', 'This card is not due yet.');
    await userEvent.keyboard('3');

    expect(await inPage('Done for now. You reviewed 1 card.')).toBeInTheDocument();
  });

  test('cards that cannot be loaded can be tried again', async () => {
    await openReview([offline, batch([card(1)])]);
    await screen.findByRole('alert');

    await userEvent.click(button('Try again'));

    expect(await screen.findByText('Q1')).toBeInTheDocument();
  });
});

test('a missed card comes back by itself', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const waiting = batch([], { againInSeconds: 600 });
  await openReview([batch([card(1)]), waiting, batch([card(1)])], { 'POST /api/cards/1/review': saved });
  await screen.findByText('Q1');
  fireEvent.click(button('Show answer'));
  fireEvent.click(button(/^Again/));

  // One message, so that a screen reader gets all of it.
  const end =
    'Done for now. You reviewed 1 card. Missed cards come back in about 10 minutes. They appear here by themselves.';
  expect(await inPage(end)).toBeInTheDocument();

  await act(() => vi.advanceTimersByTimeAsync(599_000));
  expect(screen.queryByText('Q1')).not.toBeInTheDocument();
  await act(() => vi.advanceTimersByTimeAsync(2_000));
  expect(await screen.findByText('Q1')).toBeInTheDocument();
});

describe('Undo', () => {
  const twoCards = [batch([card(1), card(2)]), batch([])];
  const rateOne = { 'POST /api/cards/1/review': saved, 'POST /api/cards/1/undo': reply(204) };
  const undoButton = () => screen.queryByRole('button', { name: 'Undo' });

  async function rateFirst(batches = twoCards, answers = rateOne) {
    const app = await openReview(batches, answers);
    await screen.findByText('Q1');
    expect(undoButton()).not.toBeInTheDocument();
    await userEvent.keyboard(' 3');
    await screen.findByRole('button', { name: 'Undo' });
    return app;
  }

  test('says what was chosen and brings the card back with its answer', async () => {
    const { requests } = await rateFirst();
    expect(await inPage('Rated Good.')).toBeInTheDocument();
    expect(screen.getByText('1 left')).toBeInTheDocument();

    await userEvent.click(button('Undo'));

    expect(await screen.findByText('Q1')).toBeInTheDocument();
    expect(screen.getByText('A1')).toHaveFocus();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    expect(undoButton()).not.toBeInTheDocument();
    expect(requests.at(-1)).toMatchObject({ path: '/api/cards/1/undo', body: { ratingId: 'r1' } });
  });

  test('an undone card can be rated again, and counts once', async () => {
    const { ratings } = await rateFirst([batch([card(1)]), batch([])]);
    await userEvent.click(button('Undo'));
    await screen.findByText('A1');

    await userEvent.keyboard('1');

    expect(await inPage('Done for now. You reviewed 1 card.')).toBeInTheDocument();
    expect(ratings().map(([, choice]) => choice)).toEqual(['good', undefined, 'again']);
  });

  test.each([
    ['z', {}],
    ['z', { ctrlKey: true }],
    ['z', { metaKey: true }],
    ['য', { code: 'KeyZ' }],
  ])('works with the key %s %j', async (key, extra) => {
    await rateFirst();

    fireEvent.keyDown(document.body, { key, ...extra });

    expect(await screen.findByText('A1')).toBeInTheDocument();
  });

  test('waits while another card is being rated', async () => {
    let answer;
    const { requests } = await rateFirst(twoCards, {
      ...rateOne,
      'POST /api/cards/2/review': () => new Promise((resolve) => (answer = resolve)),
    });
    await userEvent.keyboard(' 3z');
    await userEvent.click(button('Undo'));
    await act(async () => answer(saved));

    await inPage('Done for now. You reviewed 2 cards.');
    expect(requests.filter(({ path }) => path.endsWith('/undo'))).toEqual([]);
  });

  test('another card cannot be rated while it runs', async () => {
    let answer;
    const { ratings } = await rateFirst(twoCards, {
      ...rateOne,
      'POST /api/cards/1/undo': () => new Promise((resolve) => (answer = resolve)),
    });
    await userEvent.keyboard('z 3');
    await act(async () => answer(reply(204)));

    expect(await screen.findByText('A1')).toBeInTheDocument();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    expect(ratings().map(([path]) => path)).toEqual(['/api/cards/1/review', '/api/cards/1/undo']);
  });

  test('works on the end screen, also while cards are still loading', async () => {
    let answer;
    const late = new Promise((resolve) => (answer = resolve));
    await rateFirst([batch([card(1)]), late]);

    await userEvent.click(button('Undo'));
    await screen.findByText('A1');
    await act(async () => answer(batch([])));

    expect(screen.getByText('A1')).toBeInTheDocument();
    expect(screen.getByText('1 left')).toBeInTheDocument();
  });

  test('that fails can be tried again', async () => {
    const { answers } = await rateFirst(twoCards, { ...rateOne, 'POST /api/cards/1/undo': offline });
    await userEvent.click(button('Undo'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
    expect(screen.getByText('Q2')).toBeInTheDocument();

    answers['POST /api/cards/1/undo'] = reply(204);
    await userEvent.click(button('Undo'));
    expect(await screen.findByText('A1')).toBeInTheDocument();
  });

  test('whose answer got lost still brings the card back', async () => {
    const { answers } = await rateFirst(twoCards, { ...rateOne, 'POST /api/cards/1/undo': offline });
    await userEvent.click(button('Undo'));
    await screen.findByRole('alert');

    answers['POST /api/cards/1/undo'] = failure(409, 'cannot_undo', 'Too late');
    await userEvent.click(button('Undo'));

    expect(await screen.findByText('A1')).toBeInTheDocument();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('is not offered once the same card is back by itself', async () => {
    const { requests } = await openReview([batch([card(1)]), batch([card(1)])], rateOne);
    await screen.findByText('Q1');
    await userEvent.keyboard(' 1');

    await waitFor(() =>
      expect(requests.filter(({ path }) => path === '/api/reviews')).toHaveLength(2),
    );
    expect(await screen.findByText('Q1')).toBeInTheDocument();
    expect(screen.queryByText('A1')).not.toBeInTheDocument();

    expect(undoButton()).not.toBeInTheDocument();
  });

  test('never puts a card in the list twice', async () => {
    let load;
    let answer;
    const late = new Promise((resolve) => (load = resolve));
    await rateFirst([batch([card(1)]), late, batch([])], {
      ...rateOne,
      'POST /api/cards/1/undo': () => new Promise((resolve) => (answer = resolve)),
    });
    await userEvent.click(button('Undo'));
    // The server has undone it, so the next cards already include it.
    await act(async () => load(batch([card(1), card(2)])));
    await screen.findByText('Q1');

    await act(async () => answer(reply(204)));

    expect(await screen.findByText('A1')).toBeInTheDocument();
    expect(screen.getByText('2 left')).toBeInTheDocument();
    await userEvent.keyboard('3');
    expect(await screen.findByText('Q2')).toBeInTheDocument();
  });

  test('that ends after leaving does not spoil the next review', async () => {
    let answer;
    await rateFirst([batch([card(1), card(2), card(3)]), batch([card(1), card(2), card(3)])], {
      ...rateOne,
      'POST /api/cards/1/undo': () => new Promise((resolve) => (answer = resolve)),
      'GET /api/decks': reply(200, {
        decks: [{ id: 'd1', name: 'HTTP', cardCount: 3, dueCount: 3, nextDueDay: '2026-12-23' }],
      }),
    });
    await userEvent.click(button('Undo'));
    await userEvent.click(screen.getByRole('link', { name: 'All decks' }));
    const again = await screen.findByRole('link', { name: 'Review 3 cards' });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    await act(async () => answer(reply(204)));

    await userEvent.click(again);

    expect(await screen.findByText('3 left')).toBeInTheDocument();
  });

  test('with Ctrl and Z leaves nothing for the browser to undo', async () => {
    await rateFirst();

    expect(fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true })).toBe(false);
  });

  test.each([
    failure(409, 'cannot_undo', 'This rating can no longer be undone.'),
    failure(404, 'not_found', 'Not found'),
  ])('that comes too late says so', async (answer) => {
    await rateFirst(twoCards, { ...rateOne, 'POST /api/cards/1/undo': answer });

    await userEvent.click(button('Undo'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This card was changed somewhere else, so the rating stays.',
    );
    expect(undoButton()).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
  });
});

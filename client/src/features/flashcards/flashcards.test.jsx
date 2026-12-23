import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import { failure, fakeServer, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const unreachable = 'Could not reach Auxi. Check your connection and try again.';
const web = { id: 'd1', name: 'Web development', cardCount: 3, dueCount: 2 };
const databases = { id: 'd2', name: 'Databases', cardCount: 1, dueCount: 0 };
const conflict = {
  id: 'c1',
  front: 'What does 409 mean?',
  back: 'Conflict',
  dueDay: '2026-12-23',
  againAt: null,
  isDue: true,
  isNew: true,
};
const missing = failure(404, 'not_found', 'Not found');

const button = (name) => screen.getByRole('button', { name });
const heading = (name) => screen.findByRole('heading', { level: 1, name });
const dialog = (name) => within(screen.getByRole('dialog', { name }));

function open(address, answers) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/decks': reply(200, { decks: [web, databases] }),
    'GET /api/decks/d1': reply(200, { deck: { id: 'd1', name: web.name }, cards: [conflict] }),
    ...answers,
  });
  return { ...server, ...renderApp(address) };
}

async function openDeck(answers) {
  const app = open('/flashcards/d1', answers);
  await heading('Web development');
  return app;
}

async function typeCard(front, back) {
  await userEvent.type(screen.getByLabelText('Front'), front);
  await userEvent.type(screen.getByLabelText('Back'), back);
}

describe('The decks page', () => {
  test('is in the menu and lists each deck with its cards', async () => {
    open('/flashcards');

    await heading('Flashcards');
    const link = await screen.findByRole('link', { name: /Web development/ });
    expect(link).toHaveTextContent('3 cards');
    expect(link).toHaveTextContent('2 due');
    expect(screen.getByRole('link', { name: /Databases/ })).toHaveTextContent('1 card');
    expect(screen.getByRole('link', { name: 'Review 2 cards' })).toHaveAttribute(
      'href',
      '/flashcards/review',
    );
    expect(screen.getByRole('link', { name: 'Flashcards' })).toHaveAttribute('aria-current', 'page');
  });

  test('without decks it explains itself and offers the form', async () => {
    open('/flashcards', { 'GET /api/decks': reply(200, { decks: [] }) });

    expect(await screen.findByRole('heading', { name: 'Make your first deck' })).toBeInTheDocument();
    expect(screen.getByLabelText('Deck name')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Review/ })).not.toBeInTheDocument();
  });

  test('a new deck opens', async () => {
    const { address, requests } = open('/flashcards', {
      'POST /api/decks': reply(201, { deck: { id: 'd1', name: 'Web development' } }),
    });

    await userEvent.type(await screen.findByLabelText('Deck name'), 'Web development{Enter}');

    await heading('Web development');
    expect(address()).toBe('/flashcards/d1');
    expect(requests.find(({ method }) => method === 'POST').body).toEqual({ name: 'Web development' });
  });

  test('leaving while a deck is made does not pull the person back', async () => {
    let answer;
    const { address } = open('/flashcards', {
      'POST /api/decks': () => new Promise((resolve) => (answer = resolve)),
    });
    await userEvent.type(await screen.findByLabelText('Deck name'), 'HTTP{Enter}');
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
    await heading('Settings');

    await act(async () => answer(reply(201, { deck: { id: 'd1', name: 'HTTP' } })));

    expect(address()).toBe('/settings');
  });

  test('a failed load can be tried again', async () => {
    const { answers } = open('/flashcards', { 'GET /api/decks': offline });
    expect(await screen.findByRole('alert')).toHaveTextContent(unreachable);

    answers['GET /api/decks'] = reply(200, { decks: [web] });
    await userEvent.click(button('Try again'));

    expect(await screen.findByRole('link', { name: /Web development/ })).toBeInTheDocument();
  });
});

describe('A deck', () => {
  test('shows its cards and when each comes back', async () => {
    const card = (id, changes) => ({ ...conflict, id, front: id, isNew: false, isDue: false, ...changes });
    await openDeck({
      'GET /api/decks/d1': reply(200, {
        deck: { id: 'd1', name: web.name },
        cards: [
          conflict,
          card('due', { isDue: true }),
          card('missed', { againAt: '2099-01-01T00:00:00.000Z' }),
          card('later', { dueDay: '2099-03-05' }),
        ],
      }),
    });

    const rows = within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('What does 409 mean?Conflict');
    ['New', 'Due now', 'Back in a few minutes', 'Mar 5, 2099'].forEach((label, index) =>
      expect(rows[index]).toHaveTextContent(label),
    );
    expect(screen.getByRole('link', { name: 'Review 2 cards' })).toHaveAttribute(
      'href',
      '/flashcards/d1/review',
    );
  });

  test('a long deck shows its cards in parts', async () => {
    const cards = Array.from({ length: 120 }, (_, id) => ({ ...conflict, id: `c${id}` }));
    await openDeck({ 'GET /api/decks/d1': reply(200, { deck: { id: 'd1', name: web.name }, cards }) });
    const rows = () => within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('listitem');
    expect(rows()).toHaveLength(50);

    await userEvent.click(button('Show more cards'));
    expect(rows()).toHaveLength(100);
    expect(rows()[50]).toHaveFocus();
    await userEvent.click(button('Show more cards'));
    expect(rows()).toHaveLength(120);
    expect(rows()[100]).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Show more cards' })).not.toBeInTheDocument();
  });

  test('adding a card clears the form for the next one', async () => {
    const { answers, requests } = await openDeck({
      'POST /api/decks/d1/cards': () => {
        const second = { ...conflict, id: 'c2', front: '404?', back: 'Not found' };
        answers['GET /api/decks/d1'] = reply(200, {
          deck: { id: 'd1', name: web.name },
          cards: [second, conflict],
        });
        return reply(201, { card: second });
      },
    });

    await typeCard('404?', 'Not found');
    await userEvent.click(button('Add card'));

    expect(await screen.findByText('404?')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Front')).toHaveValue(''));
    expect(screen.getByLabelText('Back')).toHaveValue('');
    expect(screen.getByLabelText('Front')).toHaveFocus();
    expect(requests.find(({ method }) => method === 'POST').body).toEqual({
      front: '404?',
      back: 'Not found',
    });
  });

  test('typing while a card is saved does not mix it with the next one', async () => {
    let answer;
    const { requests } = await openDeck({
      'POST /api/decks/d1/cards': () => new Promise((resolve) => (answer = resolve)),
    });
    await typeCard('One', '1');
    await userEvent.click(button('Add card'));
    await userEvent.type(screen.getByLabelText('Front'), 'Two');
    await act(async () => answer(reply(201, { card: conflict })));

    await waitFor(() => expect(screen.getByLabelText('Front')).toHaveValue(''));
    await typeCard('Two', '2');
    await userEvent.click(button('Add card'));
    const sent = requests.filter(({ method }) => method === 'POST').map(({ body }) => body);
    expect(sent).toEqual([
      { front: 'One', back: '1' },
      { front: 'Two', back: '2' },
    ]);
  });

  test('the form is ready before the list has loaded again', async () => {
    const { answers } = await openDeck({
      'POST /api/decks/d1/cards': () => {
        answers['GET /api/decks/d1'] = () => new Promise(() => {});
        return reply(201, { card: conflict });
      },
    });
    await typeCard('One', '1');
    await userEvent.click(button('Add card'));

    await waitFor(() => expect(screen.getByLabelText('Front')).toHaveValue(''));
    expect(button('Add card')).not.toHaveAttribute('aria-disabled');
  });

  test('Enter makes a new line, Ctrl and Enter saves', async () => {
    const { requests } = await openDeck({
      'POST /api/decks/d1/cards': reply(201, { card: conflict }),
    });

    await typeCard('One{Enter}two', 'Back');
    expect(requests.some(({ method }) => method === 'POST')).toBe(false);
    await userEvent.type(screen.getByLabelText('Back'), '{Control>}{Enter}{/Control}');

    await waitFor(() =>
      expect(requests.find(({ method }) => method === 'POST')?.body).toEqual({
        front: 'One\ntwo',
        back: 'Back',
      }),
    );
  });

  test('a card added to a deck that was deleted elsewhere says so and keeps the text', async () => {
    await openDeck({ 'POST /api/decks/d1/cards': missing });

    await typeCard('404?', 'Not found');
    await userEvent.click(button('Add card'));

    expect(await screen.findByRole('alert')).toHaveTextContent("This deck doesn't exist any more.");
    expect(screen.getByLabelText('Front')).toHaveValue('404?');
  });

  test('editing starts with the saved text and keeps it when saving fails', async () => {
    const { answers, requests } = await openDeck({ 'PATCH /api/cards/c1': offline });
    await userEvent.click(button(/^Edit/));
    const edit = dialog('Edit card');
    expect(edit.getByLabelText('Front')).toHaveValue('What does 409 mean?');

    await userEvent.type(edit.getByLabelText('Back'), ' with saved data');
    await userEvent.click(edit.getByRole('button', { name: 'Save card' }));
    expect(await edit.findByRole('alert')).toHaveTextContent(unreachable);
    expect(edit.getByLabelText('Back')).toHaveValue('Conflict with saved data');

    answers['PATCH /api/cards/c1'] = reply(200, { card: conflict });
    await userEvent.click(edit.getByRole('button', { name: 'Save card' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(requests.findLast(({ method }) => method === 'PATCH').body.back).toBe(
      'Conflict with saved data',
    );
  });

  test('deleting a card asks first and leaves the focus on the page', async () => {
    const { answers, requests } = await openDeck({
      'DELETE /api/cards/c1': () => {
        answers['GET /api/decks/d1'] = reply(200, { deck: { id: 'd1', name: web.name }, cards: [] });
        return reply(204);
      },
    });

    await userEvent.click(button(/^Delete What/));
    expect(requests.some(({ method }) => method === 'DELETE')).toBe(false);
    await userEvent.click(dialog('Delete this card?').getByRole('button', { name: 'Delete card' }));

    expect(await screen.findByText('This deck has no cards yet.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body).not.toHaveFocus();
  });

  test('can be renamed', async () => {
    const { answers } = await openDeck({
      'PATCH /api/decks/d1': ({ name }) => {
        answers['GET /api/decks/d1'] = reply(200, { deck: { id: 'd1', name }, cards: [] });
        return reply(200, { deck: { id: 'd1', name } });
      },
    });

    await userEvent.click(button('Rename'));
    const name = dialog('Rename deck').getByLabelText('Deck name');
    await userEvent.clear(name);
    await userEvent.type(name, 'HTTP{Enter}');

    await heading('HTTP');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('deleting it says how many cards go with it', async () => {
    const { answers, address } = await openDeck({
      'DELETE /api/decks/d1': () => {
        answers['GET /api/decks/d1'] = missing;
        answers['GET /api/decks'] = reply(200, { decks: [databases] });
        return reply(204);
      },
    });

    await userEvent.click(button('Delete deck'));
    const ask = dialog('Delete this deck?');
    expect(ask.getByText("This deletes the deck and its 1 card. It can't be undone.")).toBeInTheDocument();
    await userEvent.click(ask.getByRole('button', { name: 'Delete deck' }));

    await heading('Flashcards');
    expect(address()).toBe('/flashcards');
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Web development/ })).not.toBeInTheDocument(),
    );
  });

  test('renaming one that was deleted elsewhere says so', async () => {
    await openDeck({ 'PATCH /api/decks/d1': missing });
    await userEvent.click(button('Rename'));

    await userEvent.type(dialog('Rename deck').getByLabelText('Deck name'), ' 2{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent("This deck doesn't exist any more.");
  });

  test('deleting one that was already deleted is fine', async () => {
    const { address } = await openDeck({ 'DELETE /api/decks/d1': missing });

    await userEvent.click(button('Delete deck'));
    await userEvent.click(dialog('Delete this deck?').getByRole('button', { name: 'Delete deck' }));

    await heading('Flashcards');
    expect(address()).toBe('/flashcards');
  });

  test('that does not exist offers a way back', async () => {
    open('/flashcards/d1', { 'GET /api/decks/d1': missing });

    expect(await screen.findByText("This deck doesn't exist any more.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All decks' })).toHaveAttribute('href', '/flashcards');
  });
});

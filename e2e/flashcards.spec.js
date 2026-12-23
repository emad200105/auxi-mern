import { expect, test } from '@playwright/test';
import {
  dialogFits,
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  heading,
  registerDirectly,
} from './helpers.js';

// Makes a deck without the forms. Gives the deck and its cards.
async function makeDeck(page, baseURL, name, cards) {
  const post = async (address, data) => {
    const response = await page.request.post(address, { headers: { Origin: baseURL }, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const { deck } = await post('/api/decks', { name });
  for (const [front, back] of cards) await post(`/api/decks/${deck.id}/cards`, { front, back });
  return deck;
}

const review = (page) => page.getByRole('link', { name: /^Review/ });

function daysFromToday(count) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

test('make a deck, add cards and review them', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/');
  await page.getByRole('link', { name: 'Go to flashcards' }).click();
  await page.getByLabel('Deck name').fill('HTTP');
  await page.getByRole('button', { name: 'Make deck' }).click();
  await expect(heading(page, 'HTTP')).toBeVisible();

  for (const [front, back] of [
    ['409?', 'Conflict'],
    ['404?', 'Not found'],
    ['201?', 'Created'],
  ]) {
    await page.getByLabel('Front').fill(front);
    await page.getByLabel('Back').fill(back);
    await page.getByRole('button', { name: 'Add card' }).click();
    await expect(page.getByLabel('Front')).toHaveValue('');
    await expect(page.getByLabel('Front')).toBeFocused();
  }

  await review(page).click();
  for (const [front, back, choice] of [
    ['409?', 'Conflict', 'Good 1 day'],
    ['404?', 'Not found', 'Easy 4 days'],
    ['201?', 'Created', 'Again 10 min'],
  ]) {
    await expect(page.getByText(front)).toBeVisible();
    await expect(page.getByText(back)).toBeHidden();
    await page.getByRole('button', { name: 'Show answer' }).click();
    await expect(page.getByText(back)).toBeVisible();
    await page.getByRole('button', { name: choice }).click();
  }
  await expect(page.getByText(/^Done for now. You reviewed 3 cards./).first()).toBeVisible();
  await expect(page.getByText(/Missed cards come back in about 10 minutes/).first()).toBeVisible();

  // What the server saved.
  const { decks } = await (await page.request.get('/api/decks')).json();
  const { cards } = await (await page.request.get(`/api/decks/${decks[0].id}`)).json();
  // Registered without a time zone, so this person's days are those of UTC.
  expect(cards.map(({ front, dueDay, isDue }) => [front, dueDay, isDue])).toEqual([
    ['201?', daysFromToday(0), false],
    ['404?', daysFromToday(4), false],
    ['409?', daysFromToday(1), false],
  ]);

  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByText('A card you missed comes back in a few minutes.')).toBeVisible();
});

test('a whole review works with the keyboard alone', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await makeDeck(page, baseURL, 'HTTP', [
    ['409?', 'Conflict'],
    ['404?', 'Not found'],
  ]);
  await page.goto('/');

  await page.getByRole('link', { name: 'Start review' }).focus();
  await page.keyboard.press('Enter');
  for (const [front, back] of [
    ['409?', 'Conflict'],
    ['404?', 'Not found'],
  ]) {
    await expect(page.getByText(front)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByText(back)).toBeFocused();
    // A second press must not choose anything.
    await page.keyboard.press('Space');
    await expect(page.getByText(back)).toBeVisible();
    await page.keyboard.press('3');
  }
  await expect(page.getByText('Done for now. You reviewed 2 cards.').first()).toBeVisible();
});

test('a double click on Show answer rates nothing', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await makeDeck(page, baseURL, 'HTTP', [['409?', 'Conflict']]);
  await page.goto('/flashcards/review');
  const show = page.getByRole('button', { name: 'Show answer' });
  const { width, height } = await show.boundingBox();

  // Not in the middle, which could fall between two of the choices.
  for (const part of [0.1, 0.4, 0.6, 0.9]) {
    await page.reload();
    await show.dblclick({ position: { x: width * part, y: height / 2 } });
    await expect(page.getByText('Conflict')).toBeVisible();
  }
  const { cards } = await (await page.request.get('/api/reviews')).json();
  expect(cards).toHaveLength(1);
});

// What the server has saved for each card of the deck.
async function savedCards(page, deck) {
  const { cards } = await (await page.request.get(`/api/decks/${deck.id}`)).json();
  return cards;
}

test('undo the last rating with the keyboard and choose again', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const deck = await makeDeck(page, baseURL, 'HTTP', [['409?', 'Conflict']]);
  await page.goto('/flashcards/review');
  await expect(page.getByText('409?')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('4');
  await expect(page.getByText('Rated Easy.').first()).toBeVisible();
  expect((await savedCards(page, deck))[0].dueDay).toBe(daysFromToday(4));

  await page.keyboard.press('Control+z');
  await expect(page.getByText('Conflict')).toBeFocused();
  expect((await savedCards(page, deck))[0]).toMatchObject({ isNew: true, isDue: true });

  await page.keyboard.press('3');
  await expect(page.getByText('Rated Good.').first()).toBeVisible();
  expect((await savedCards(page, deck))[0].dueDay).toBe(daysFromToday(1));
});

test('a double click on Undo takes back one rating', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await makeDeck(page, baseURL, 'HTTP', [
    ['409?', 'Conflict'],
    ['404?', 'Not found'],
  ]);
  await page.goto('/flashcards/review');
  await expect(page.getByText('409?')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('3');

  await page.getByRole('button', { name: 'Undo' }).dblclick();

  await expect(page.getByText('Conflict')).toBeVisible();
  await expect(page.getByText('2 left')).toBeVisible();
  const { dueCount } = await (await page.request.get('/api/reviews')).json();
  expect(dueCount).toBe(2);
});

test('a slow double tap changes only one thing', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const deck = await makeDeck(page, baseURL, 'HTTP', [
    ['409?', 'Conflict'],
    ['404?', 'Not found'],
  ]);
  // Slow enough for the answer of the first tap to arrive before the second.
  const tapTwice = async (button) => {
    const { x, y, width, height } = await button.boundingBox();
    const place = [x + width / 2, y + height / 2];
    await page.mouse.click(...place);
    await page.waitForTimeout(200);
    await page.mouse.click(...place);
    await page.waitForTimeout(200);
  };
  const newCards = async () => (await savedCards(page, deck)).filter(({ isNew }) => isNew).length;
  await page.goto('/flashcards/review');
  await expect(page.getByText('409?')).toBeFocused();

  for (const name of [/^Again/, /^Hard/, /^Good/, /^Easy/]) {
    if (await page.getByRole('button', { name: 'Show answer' }).isVisible()) {
      await tapTwice(page.getByRole('button', { name: 'Show answer' }));
    }
    expect(await newCards()).toBe(2);
    await tapTwice(page.getByRole('button', { name }));
    expect(await newCards()).toBe(1);
    await tapTwice(page.getByRole('button', { name: 'Undo' }));
    expect(await newCards()).toBe(2);
  }
});

test('practice a deck with the keyboard, then the missed card', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const deck = await makeDeck(page, baseURL, 'HTTP', [
    ['Q1', 'A1'],
    ['Q2', 'A2'],
  ]);
  const before = await savedCards(page, deck);
  await page.goto(`/flashcards/${deck.id}`);
  await page.getByRole('link', { name: 'Practice' }).focus();
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Practice')).toBeVisible();

  for (const key of ['1', '2']) {
    await expect(page.getByText(/^Q\d$/)).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.getByText(/^A\d$/)).toBeFocused();
    await page.keyboard.press(key);
  }
  await expect(page.getByText('You knew 1 of 2.').first()).toBeVisible();

  await page.getByRole('button', { name: 'Practice the 1 you missed' }).click();
  await page.getByRole('button', { name: 'Show answer' }).dblclick();
  await page.getByRole('button', { name: 'Knew it', exact: true }).dblclick();
  await expect(page.getByText('You knew it.').first()).toBeVisible();
  expect(await savedCards(page, deck)).toEqual(before);
});

test('paste many cards, fix a line and add them once', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const deck = await makeDeck(page, baseURL, 'HTTP', []);
  await page.goto(`/flashcards/${deck.id}`);
  await page.getByRole('link', { name: 'Add many at once' }).click();
  const text = page.getByLabel('Cards, one per line');

  await text.fill('409 | Conflict\n404\tNot found\n201');
  await expect(page.getByText(/^Line 3:/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add 2 cards' })).toBeDisabled();
  await text.press('End');
  await text.pressSequentially(' | Created');
  await page.getByRole('button', { name: 'Add 3 cards' }).dblclick();

  await expect(page.getByText('3 cards added.').first()).toBeVisible();
  expect((await savedCards(page, deck)).map(({ front }) => front)).toEqual(['201', '404', '409']);
});

test('edit and delete a card, rename and delete the deck', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const deck = await makeDeck(page, baseURL, 'HTTP', [['409?', 'Conflict']]);
  await page.goto(`/flashcards/${deck.id}`);

  await page.getByRole('button', { name: 'Edit 409?' }).click();
  await page.getByRole('dialog').getByLabel('Front').fill('410?');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('410?')).toBeVisible();

  await page.getByRole('button', { name: 'Delete 410?' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete card' }).click();
  await expect(page.getByText('This deck has no cards yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByRole('dialog').getByLabel('Deck name').fill('Status codes');
  await page.keyboard.press('Enter');
  await expect(heading(page, 'Status codes')).toBeVisible();

  await page.getByRole('button', { name: 'Delete deck' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete deck' }).click();
  await expect(heading(page, 'Flashcards')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Make your first deck' })).toBeVisible();
});

// Every page and dialog about flashcards, with text that is hard to fit.
async function visitEveryScreen(page, baseURL, check) {
  await registerDirectly(page.request, baseURL);
  await page.goto('/flashcards');
  await expect(page.getByRole('heading', { name: 'Make your first deck' })).toBeVisible();
  await check('no decks');

  const code = 'function veryLongNameWithoutAnySpaces(argument) {\n  return argument;\n}';
  const deck = await makeDeck(page, baseURL, 'W'.repeat(60), [
    ['W'.repeat(300), 'x'.repeat(1000)],
    [code, Array.from({ length: 40 }, (_, line) => `line ${line}`).join('\n')],
  ]);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Start review' })).toBeVisible();
  await expect(page.getByText('W'.repeat(300))).toBeVisible();
  await check('home with due cards');

  await page.goto('/flashcards');
  await expect(review(page)).toBeVisible();
  await check('decks');

  await page.goto(`/flashcards/${deck.id}`);
  await expect(review(page)).toBeVisible();
  await check('a deck');
  for (const name of [/^Edit function/, /^Delete W/, 'Rename', 'Delete deck']) {
    await page.getByRole('button', { name }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await check(`dialog ${name}`, { dialog: true });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }

  await page.goto(`/flashcards/${deck.id}/add`);
  await expect(page.getByText('Your cards appear here before anything is saved.')).toBeVisible();
  await check('add many, empty');
  const long = `${'W'.repeat(500)} | ${'x'.repeat(900)}`;
  await page.getByLabel('Cards, one per line').fill(`${long}\nno separator`);
  await expect(page.getByText(/^Line 2:/)).toBeVisible();
  await check('add many, with a problem');

  await page.goto(`/flashcards/${deck.id}/practice`);
  for (let left = 2; left > 0; left--) {
    await page.getByRole('button', { name: 'Show answer' }).click();
    await check(`practice, ${left} left`);
    await page.getByRole('button', { name: "Didn't know it" }).click();
  }
  await expect(page.getByText('You knew 0 of 2.').first()).toBeVisible();
  await check('practice score');

  await page.goto(`/flashcards/${deck.id}/review`);
  await expect(page.getByRole('button', { name: 'Show answer' })).toBeVisible();
  await check('a question');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await check('an answer');
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByText(code)).toBeVisible();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await check('code');
  await page.getByRole('button', { name: /^Again/ }).click();
  await expect(page.getByText(/Missed cards/).first()).toBeVisible();
  await check('the end');
}

test('long words, code and many lines fit at 360px', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await visitEveryScreen(page, baseURL, async (where, { dialog } = {}) => {
    await hasNoSidewaysScrolling(page, where);
    if (dialog) await dialogFits(page, where);
  });
});

test('accessibility scan finds no serious problems', async ({ page, baseURL }) => {
  await visitEveryScreen(page, baseURL, (where) => hasNoSeriousAccessibilityProblems(page, where));
});

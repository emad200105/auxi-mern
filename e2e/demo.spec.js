import { expect, test } from '@playwright/test';
import { hasNoSeriousAccessibilityProblems, hasNoSidewaysScrolling, heading } from './helpers.js';

async function openDemo(page) {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try the demo' }).dblclick();
  await expect(heading(page, 'Hello, Demo student')).toBeVisible();
}

test('try the demo: review a card, chat with someone who answers, and end it', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole('button', { name: 'End demo' })).toBeVisible();
  await page.getByRole('link', { name: 'Start review' }).click();
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByText('+1 point.').first()).toBeVisible();

  await page.getByRole('link', { name: 'Chat 1 unread' }).click();
  await page.getByRole('link', { name: /^Nadia Rahman/ }).click();
  await page.getByRole('textbox', { name: 'Message to Nadia Rahman' }).fill('Hello');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeInViewport({ ratio: 1 });
  const messages = page.getByRole('log').getByRole('listitem');
  await expect(messages).toHaveCount(5);

  await page.getByRole('button', { name: 'End demo' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'End demo' }).click();
  await expect(page.getByText(/^The demo is over/).first()).toBeVisible();
});

test('every page of a filled demo fits at 360px and has no accessibility problems', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 360, height: 800 });
  await openDemo(page);
  for (const [address, ready] of [
    ['/', page.getByRole('list', { name: 'Ranking' })],
    ['/flashcards', page.getByText('Algorithms')],
    ['/notes', page.getByText('Graph algorithms')],
    ['/tasks', page.getByText('Revise graph algorithms')],
    ['/calendar', page.getByRole('list', { name: 'Upcoming events' })],
    ['/feed', page.getByAltText('Picture by Omar Haddad')],
    ['/people', page.getByRole('list', { name: 'Ranking' })],
    ['/chat', page.getByRole('list', { name: 'Chats' })],
    ['/settings', page.getByRole('button', { name: 'Mug' })],
  ]) {
    await page.goto(address);
    await expect(ready.first()).toBeVisible();
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
  }
});

test('a wide screen has something beside the feed, a narrow one does not', async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 950 });
  await openDemo(page);
  await page.goto('/feed');
  const beside = page.getByRole('region', { name: 'People you follow' });
  await expect(beside).toBeInViewport();
  // The whole width is used.
  const [box, main] = await Promise.all([beside.boundingBox(), page.locator('main').boundingBox()]);
  expect(main.x + main.width - (box.x + box.width)).toBeLessThan(60);
  const picture = page.getByRole('img', { name: 'Picture by Omar Haddad' });
  expect((await picture.boundingBox()).width).toBeGreaterThan(400);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(beside).toBeHidden();
});

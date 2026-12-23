import { expect, test } from '@playwright/test';
import {
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  heading,
  newPerson,
  registerDirectly,
} from './helpers.js';

const idOf = async (page) => (await (await page.request.get('/api/account')).json()).account.id;
const messagesOf = (page) => page.getByRole('log').getByRole('listitem');

async function write(page, text) {
  await page.getByRole('textbox', { name: /^Message to/ }).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

test('two people chat live, and one comes back after losing the connection', async ({
  page,
  browser,
  baseURL,
}) => {
  const [ann, bob] = [newPerson(), newPerson()];
  await registerDirectly(page.request, baseURL, ann);
  const context = await browser.newContext({ baseURL });
  const other = await context.newPage();
  await registerDirectly(context.request, baseURL, bob);

  await page.goto(`/people/${await idOf(other)}`);
  await page.getByRole('link', { name: 'Message' }).click();
  await expect(heading(page, bob.displayName)).toBeVisible();
  await other.goto('/');
  await write(page, 'Hello');
  await expect(messagesOf(page)).toHaveCount(1);
  await expect(page.getByText('Sending')).toHaveCount(0);

  // The other one is on Home and sees it without doing anything.
  await other.getByRole('link', { name: 'Chat 1 unread' }).click();
  await other.getByRole('link', { name: new RegExp(`^${ann.displayName}`) }).click();
  await expect(messagesOf(other)).toContainText(['Hello']);
  await expect(other.getByRole('link', { name: 'Chat', exact: true })).toBeVisible();
  const chat = page.getByRole('region', { name: /^Chat with/ });
  await expect(chat.getByText('Online', { exact: true })).toBeVisible();

  await context.setOffline(true);
  await write(other, 'Are you there?');
  await expect(other.getByText(/^Not sent\./)).toBeVisible();
  await context.setOffline(false);
  await other.getByRole('button', { name: 'Send again' }).click();
  await expect(messagesOf(page)).toHaveCount(2);
  await expect(messagesOf(other)).toHaveCount(2);

  await page.getByRole('button', { name: 'Delete message' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete message' }).click();
  await expect(messagesOf(other).first()).toContainText('Message deleted');

  await context.close();
  await expect(page.getByText('Not online')).toBeVisible({ timeout: 10_000 });
});

test('chat pages fit at 360px, start at the newest message, and have no accessibility problems', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await registerDirectly(page.request, baseURL);
  const context = await browser.newContext({ baseURL });
  await registerDirectly(context.request, baseURL);
  const me = await idOf(page);
  const them = (await (await context.request.get('/api/account')).json()).account.id;
  for (let i = 0; i < 12; i++) {
    const clientId = crypto.randomUUID();
    const data = { text: `${'W'.repeat(60)} ${i}`, clientId };
    const res = await context.request.post(`/api/chats/${me}`, { headers: { Origin: baseURL }, data });
    expect(res.status()).toBe(201);
  }
  for (const [address, ready] of [
    ['/chat', page.getByRole('list', { name: 'Chats' }).first()],
    [`/chat/${them}`, messagesOf(page).last()],
  ]) {
    await page.goto(address);
    await expect(ready).toBeInViewport();
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
  }
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeInViewport();
  await write(page, 'Short');
  await expect(messagesOf(page).last()).toBeInViewport();
  await context.close();
});

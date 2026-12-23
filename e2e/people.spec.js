import { expect, test } from '@playwright/test';
import {
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  heading,
  newPerson,
  registerDirectly,
} from './helpers.js';

// A second person with their own cookies.
async function otherPerson(browser, baseURL, person = newPerson()) {
  const context = await browser.newContext({ baseURL });
  await registerDirectly(context.request, baseURL, person);
  const { account } = await (await context.request.get('/api/account')).json();
  const send = (method, address, data) =>
    context.request[method](address, { headers: { Origin: baseURL }, data });
  return { ...account, send, close: () => context.close() };
}

test('find someone, follow them, read a shared note, then block', async ({ page, browser, baseURL }) => {
  const ann = await otherPerson(browser, baseURL);
  await ann.send('post', '/api/notes', { title: 'Graphs', text: 'BFS\nDFS', shared: true });
  await ann.send('post', '/api/notes', { title: 'Diary', text: 'Secret' });
  await registerDirectly(page.request, baseURL);

  await page.goto('/people');
  await page.getByLabel('Display name').fill(ann.displayName.slice(-6).toUpperCase());
  await page.getByRole('link', { name: ann.displayName }).click();
  await page.getByRole('button', { name: 'Follow' }).dblclick();
  await expect(page.getByRole('link', { name: /^Graphs/ })).toBeVisible();
  await expect(page.getByText('Diary')).toHaveCount(0);
  await page.getByRole('link', { name: /^Graphs/ }).click();
  await expect(heading(page, 'Graphs')).toBeVisible();

  await page.getByRole('link', { name: 'Back to the profile' }).click();
  await page.getByRole('button', { name: 'Block' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Block', exact: true }).click();
  await expect(heading(page, 'People')).toBeVisible();
  await page.goto(`/people/${ann.id}`);
  await expect(page.getByText('This person cannot be found.')).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('button', { name: `Unblock ${ann.displayName}` }).click();
  await expect(page.getByText('You have not blocked anyone.')).toBeVisible();
  await ann.close();
});

test('people pages fit at 360px and have no accessibility problems', async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const id = newPerson().email.slice(0, 8);
  const ann = await otherPerson(browser, baseURL, { ...newPerson(), displayName: 'W'.repeat(16) + id });
  const { note } = await (
    await ann.send('post', '/api/notes', { title: 'W'.repeat(100), text: 'x'.repeat(3000), shared: true })
  ).json();
  await registerDirectly(page.request, baseURL);
  await page.request.put(`/api/people/${ann.id}/follow`, { headers: { Origin: baseURL } });
  for (const [address, ready] of [
    ['/people', page.getByRole('list', { name: 'Ranking' })],
    [`/people/${ann.id}`, page.getByRole('list', { name: 'Shared notes' })],
    [`/people/${ann.id}/notes/${note.id}`, page.getByRole('article')],
    ['/settings', page.getByText('You have not blocked anyone.')],
  ]) {
    await page.goto(address);
    await expect(ready).toBeVisible();
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
  }
  await ann.close();
});

import { expect, test } from '@playwright/test';
import {
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  heading,
  registerDirectly,
} from './helpers.js';

test('write, search, change and delete a note', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/notes');
  await page.getByRole('link', { name: 'New note' }).click();
  await page.getByLabel('Title').fill('Graphs');
  await page.getByLabel('Note', { exact: true }).fill('BFS uses a queue\n\nDFS uses a stack');
  await page.getByRole('button', { name: 'Save note' }).dblclick();
  await expect(heading(page, 'Graphs')).toBeVisible();

  await page.getByLabel('Share with followers').check();
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.locator('main').getByText('Note saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Share with followers')).toBeChecked();
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('BFS uses a queue\n\nDFS uses a stack');

  await page.getByRole('link', { name: 'All notes' }).click();
  await page.getByLabel('Search').fill('stack');
  await expect(page.getByRole('link', { name: /^Graphs/ })).toHaveCount(1);
  await page.getByLabel('Search').fill('nothing like it');
  await expect(page.getByText('No note has these words.')).toBeVisible();
  await page.getByLabel('Search').fill('');
  await page.getByRole('link', { name: /^Graphs/ }).click();

  await page.getByRole('button', { name: 'Delete note' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete note' }).click();
  await expect(page.locator('main').getByText('Note deleted.')).toBeVisible();
});

test('note pages fit at 360px and have no accessibility problems', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await registerDirectly(page.request, baseURL);
  const response = await page.request.post('/api/notes', {
    headers: { Origin: baseURL },
    data: { title: 'W'.repeat(100), text: 'x'.repeat(5000), shared: true },
  });
  const { note } = await response.json();
  for (const address of ['/study', '/more', '/notes', '/notes/new', `/notes/${note.id}`]) {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('main .animate-spin')).toHaveCount(0);
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
  }
});

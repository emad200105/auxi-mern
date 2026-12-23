import { expect, test } from '@playwright/test';
import {
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  registerDirectly,
} from './helpers.js';

test('a timer goes on over a reload, pauses and resets', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/timer');
  await page.getByRole('button', { name: 'Start 5 minutes' }).dblclick();
  await expect(page.getByRole('timer')).toHaveText(/^04:5\d$/);
  await page.reload();
  await expect(page.getByRole('timer')).toHaveText(/^04:5\d$/);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Go on' })).toBeVisible();
  const left = await page.getByRole('timer').textContent();
  await page.goto('/');
  await expect(page.getByRole('timer')).toHaveText(left);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByRole('button', { name: '25 min' })).toBeVisible();
});

test('a note earns a point, which shows at once', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/notes/new');
  await page.getByLabel('Title').fill('Graphs');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('+1 point.').first()).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByText('1 point', { exact: true })).toBeVisible();
});

test('the timer page fits at 360px and has no accessibility problems', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await registerDirectly(page.request, baseURL);
  await page.goto('/timer');
  for (const name of ['Start 25 minutes', 'Pause', 'Go on']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
    await hasNoSidewaysScrolling(page, name);
    await hasNoSeriousAccessibilityProblems(page, name);
    await page.getByRole('button', { name }).click();
  }
});

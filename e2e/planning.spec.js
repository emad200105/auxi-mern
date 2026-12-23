import { expect, test } from '@playwright/test';
import {
  choosePicture,
  dialogFits,
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  registerDirectly,
} from './helpers.js';

test('add, move, finish and delete a task', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/tasks');
  await page.getByRole('button', { name: 'New task' }).click();
  await page.getByLabel('Task', { exact: true }).fill('Essay');
  await page.getByLabel('Due').fill('2030-01-05');
  await page.getByRole('button', { name: 'Add task' }).dblclick();
  const first = page.getByRole('region', { name: /Do first/ });
  await expect(first.getByText('Due Jan 5, 2030')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Essay' })).toHaveCount(1);

  await page.getByRole('button', { name: 'Change Essay' }).click();
  await page.getByLabel('Group').selectOption('plan');
  await page.getByRole('button', { name: 'Save task' }).click();
  await expect(page.getByRole('region', { name: /^Plan/ }).getByText('Essay')).toBeVisible();

  await page.getByRole('checkbox', { name: 'Essay' }).click();
  await page.getByText('Finished (1)').click();
  await expect(page.getByRole('list', { name: 'Finished tasks' }).getByText('Essay')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Finished (1)')).toBeVisible();
});

test('add an event with a picture, see it on its day and on Home', async ({ page, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  await page.goto('/calendar');
  await page.getByRole('button', { name: 'New event' }).click();
  await page.getByLabel('Event', { exact: true }).fill('Exam');
  await page.getByLabel('Time').fill('09:30');
  await choosePicture(page);
  await page.getByRole('button', { name: 'Add event' }).dblclick();
  await expect(page.getByRole('dialog')).toBeHidden();
  const day = page.getByRole('list', { name: 'Events of the day' });
  await expect(day.getByText('09:30')).toBeVisible();
  await expect(day.getByRole('img')).toHaveJSProperty('naturalWidth', 64);
  await expect(page.getByRole('button', { name: /, 1 event$/ })).toHaveCount(1);

  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Upcoming' }).getByText('Exam')).toBeVisible();
});

test('planning pages fit at 360px and have no accessibility problems', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await registerDirectly(page.request, baseURL);
  const post = async (address, data) =>
    expect((await page.request.post(address, { headers: { Origin: baseURL }, data })).status()).toBe(201);
  const long = 'W'.repeat(200);
  await post('/api/tasks', { title: long, dueDay: '2020-01-05', urgent: true, important: true });
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 4; i++) await post('/api/events', { title: long, day: today, time: '10:00', notes: long });

  for (const [address, ready, dialogs] of [
    ['/tasks', page.getByRole('checkbox', { name: long }), ['New task', `Change ${long}`]],
    ['/calendar', page.getByRole('list', { name: 'Upcoming events' }), ['New event']],
    ['/', page.getByRole('list', { name: 'Upcoming events' }), []],
  ]) {
    await page.goto(address);
    await expect(ready).toBeVisible();
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
    for (const name of dialogs) {
      await page.getByRole('button', { name }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await dialogFits(page, name);
      await hasNoSeriousAccessibilityProblems(page, name);
      await page.keyboard.press('Escape');
    }
  }
});

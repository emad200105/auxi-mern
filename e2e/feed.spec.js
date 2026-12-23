import { expect, test } from '@playwright/test';
import {
  choosePicture,
  dialogFits,
  hasNoSeriousAccessibilityProblems,
  hasNoSidewaysScrolling,
  heading,
  otherPerson,
  registerDirectly,
} from './helpers.js';

test('post a picture, get a comment, delete it and the post', async ({ page, browser, baseURL }) => {
  await registerDirectly(page.request, baseURL);
  const text = `Exam week ${Date.now()}`;
  await page.goto('/feed');
  await page.getByLabel('What do you want to share?').fill(text);
  await choosePicture(page);
  await page.getByRole('button', { name: 'Post', exact: true }).dblclick();
  const card = page.getByRole('article').filter({ hasText: text });
  await expect(card).toHaveCount(1);
  await expect(card.getByRole('img', { name: /^Picture by/ })).toHaveJSProperty('naturalWidth', 64);
  await expect(page.getByText('+10 points.').first()).toBeVisible();

  await card.getByRole('link', { name: 'Comment' }).click();
  await expect(heading(page, 'Post')).toBeVisible();
  const ann = await otherPerson(browser, baseURL);
  const added = await ann.send('post', `/api/posts/${page.url().split('/').at(-1)}/comments`, {
    text: 'Good luck',
  });
  expect(added.status()).toBe(201);
  await ann.close();

  await page.getByLabel('Your comment').fill('Thanks');
  await page.getByRole('button', { name: 'Add comment' }).click();
  const list = page.getByRole('list', { name: 'Comments' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await list.getByRole('listitem').first().getByRole('button', { name: 'Delete comment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete comment' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);

  await page.getByRole('button', { name: 'Delete post' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete post' }).click();
  await expect(heading(page, 'Feed')).toBeVisible();
  await expect(page.getByText(text)).toHaveCount(0);
});

test('feed pages fit at 360px and have no accessibility problems', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await registerDirectly(page.request, baseURL);
  const headers = { Origin: baseURL };
  const long = 'W'.repeat(400);
  const res = await page.request.post('/api/posts', { headers, multipart: { text: long } });
  const { post } = await res.json();
  await page.request.post(`/api/posts/${post.id}/comments`, { headers, data: { text: long } });
  for (const [address, ready] of [
    ['/feed', page.getByRole('article').first()],
    [`/feed/${post.id}`, page.getByRole('list', { name: 'Comments' })],
  ]) {
    await page.goto(address);
    await expect(ready).toBeVisible();
    await hasNoSidewaysScrolling(page, address);
    await hasNoSeriousAccessibilityProblems(page, address);
  }
  await page.getByRole('button', { name: 'Edit post' }).click();
  await dialogFits(page, 'Edit post');
});

import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';

export const password = 'password123';

// Each test makes its own account, so tests can run at the same time.
export function newPerson() {
  const id = randomUUID().slice(0, 8);
  return { email: `${id}@example.com`, displayName: `Sam ${id}`, password };
}

// Registers without the form. With `page.request` the page is then logged in; the
// `request` of a test has its own cookies, so the page stays logged out.
export async function registerDirectly(request, baseURL, person = newPerson()) {
  const response = await request.post('/api/account/register', {
    headers: { Origin: baseURL },
    data: person,
  });
  expect(response.status()).toBe(201);
  return person;
}

export const heading = (page, name) => page.getByRole('heading', { level: 1, name });

// A real, small PNG: the page itself draws it.
export async function choosePicture(page) {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = '#ff7a59';
    context.fillRect(0, 0, 64, 64);
    return canvas.toDataURL('image/png');
  });
  await page.getByLabel('Picture file').setInputFiles({
    name: 'picture.png',
    mimeType: 'image/png',
    buffer: Buffer.from(dataUrl.split(',')[1], 'base64'),
  });
}

export async function hasNoSidewaysScrolling(page, where) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(sizes.scrollWidth, where).toBeLessThanOrEqual(sizes.innerWidth);
}

export async function dialogFits(page, where) {
  const overflow = await page
    .getByRole('dialog')
    .evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
  expect(overflow, where).toBeLessThanOrEqual(0);
}

export async function hasNoSeriousAccessibilityProblems(page, where) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter(({ impact }) => impact === 'serious' || impact === 'critical')
    .map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`);
  expect(serious, where).toEqual([]);
}

// A second person with their own cookies.
export async function otherPerson(browser, baseURL, person = newPerson()) {
  const context = await browser.newContext({ baseURL });
  await registerDirectly(context.request, baseURL, person);
  const { account } = await (await context.request.get('/api/account')).json();
  const send = (method, address, data) =>
    context.request[method](address, { headers: { Origin: baseURL }, data });
  return { ...account, send, close: () => context.close() };
}

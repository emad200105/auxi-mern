import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const password = 'password123';

// Each test makes its own account, so tests can run at the same time.
function newPerson() {
  const id = randomUUID().slice(0, 8);
  return { email: `${id}@example.com`, displayName: `Sam ${id}`, password };
}

// Registers without the form and leaves the page logged in.
async function registerDirectly(page, baseURL, person = newPerson()) {
  const response = await page.request.post('/api/account/register', {
    headers: { Origin: baseURL },
    data: person,
  });
  expect(response.status()).toBe(201);
  return person;
}

const heading = (page, name) => page.getByRole('heading', { level: 1, name });

async function logInThroughForm(page, { email, password: typed }) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(typed);
  await page.getByRole('button', { name: 'Log in' }).click();
}

// A real, small PNG: the page itself draws it.
async function choosePicture(page) {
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

const savedPicture = (page) => page.locator('main img[src^="/uploads/"]');

test('register, change name, log out, log in, delete account', async ({ page }) => {
  const person = newPerson();
  const newName = `${person.displayName} Lee`;

  await page.goto('/register');
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Display name').fill(person.displayName);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(heading(page, `Hello, ${person.displayName}`)).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Display name').fill(newName);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved.').first()).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(heading(page, 'Log in')).toBeVisible();

  await logInThroughForm(page, person);
  await expect(heading(page, `Hello, ${newName}`)).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await dialog.getByLabel('Your display name').fill(newName);
  await dialog.getByLabel('Password', { exact: true }).fill(person.password);
  await dialog.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('Your account has been deleted.').first()).toBeVisible();

  await logInThroughForm(page, person);
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect');
  await expect(page).toHaveURL('/login');
});

test('the whole login form works by keyboard', async ({ page, request, baseURL }) => {
  const person = newPerson();
  // `request` has its own cookies, so the page stays logged out.
  await request.post('/api/account/register', { headers: { Origin: baseURL }, data: person });

  await page.goto('/login');
  await expect(heading(page, 'Log in')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(person.email);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await page.keyboard.type(person.password);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(heading(page, `Hello, ${person.displayName}`)).toBeVisible();
});

test('a logged-out visitor to Settings returns there after logging in', async ({
  page,
  request,
  baseURL,
}) => {
  const person = newPerson();
  await request.post('/api/account/register', { headers: { Origin: baseURL }, data: person });

  await page.goto('/settings');
  await expect(page).toHaveURL('/login');
  await logInThroughForm(page, person);
  await expect(heading(page, 'Settings')).toBeVisible();
  await expect(page).toHaveURL('/settings');
});

test('Escape closes a dialog and returns the focus', async ({ page, baseURL }) => {
  await registerDirectly(page, baseURL);
  await page.goto('/settings');
  const opener = page.getByRole('button', { name: 'Delete account' });

  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('upload a profile picture and remove it', async ({ page, baseURL }) => {
  await registerDirectly(page, baseURL);
  await page.goto('/settings');

  await choosePicture(page);
  await page.getByRole('button', { name: 'Save picture' }).click();
  await expect(page.getByText('Picture saved.').first()).toBeVisible();
  // Loaded, not only linked.
  await expect(savedPicture(page)).toHaveJSProperty('naturalWidth', 64);
  await page.reload();
  await expect(savedPicture(page)).toHaveJSProperty('naturalWidth', 64);

  await page.getByRole('button', { name: 'Remove picture' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove picture' }).click();
  await expect(page.getByText('Picture removed.').first()).toBeVisible();
  await expect(savedPicture(page)).toHaveCount(0);
});

test('changing the password while a picture uploads keeps you logged in', async ({
  page,
  baseURL,
}) => {
  await registerDirectly(page, baseURL);
  await page.goto('/settings');

  // The gate: the server's answer to the upload is held back until it is opened.
  const gate = Promise.withResolvers();
  const held = Promise.withResolvers();
  await page.route('**/api/account/picture', async (route) => {
    const response = await route.fetch();
    held.resolve();
    await gate.promise;
    await route.fulfill({ response });
  });
  await choosePicture(page);
  await page.getByRole('button', { name: 'Save picture' }).click();
  await held.promise;

  await page.getByLabel('Current password', { exact: true }).fill(password);
  await page.getByLabel('New password', { exact: true }).fill('a-new-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed.').first()).toBeVisible();

  gate.resolve();
  await expect(page.getByText('Picture saved.').first()).toBeVisible();
  // Asks the server again, with whatever cookie the browser now has.
  await page.reload();
  await expect(heading(page, 'Settings')).toBeVisible();
});

async function hasNoSidewaysScrolling(page, where) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(sizes.scrollWidth, where).toBeLessThanOrEqual(sizes.innerWidth);
}

async function dialogFits(page, where) {
  const overflow = await page
    .getByRole('dialog')
    .evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth);
  expect(overflow, where).toBeLessThanOrEqual(0);
}

// Every page and dialog that exists. `check` runs on each.
async function visitEveryScreen(page, baseURL, check) {
  // The longest name and a long email, the hardest to fit.
  const id = randomUUID().slice(0, 8);
  const person = {
    email: `${'long'.repeat(10)}.${id}@example.com`,
    displayName: `${'W'.repeat(16)}${id}`,
    password,
  };

  await page.goto('/login');
  await expect(heading(page, 'Log in')).toBeVisible();
  await check('login');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await check('login with errors');

  await page.goto('/register');
  await expect(heading(page, 'Create an account')).toBeVisible();
  await check('register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
  await check('register with errors');

  await registerDirectly(page, baseURL, person);
  await page.goto('/');
  await expect(heading(page, `Hello, ${person.displayName}`)).toBeVisible();
  await check('home');

  await page.goto('/settings');
  await expect(heading(page, 'Settings')).toBeVisible();
  await check('settings');

  await page.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('delete dialog', { dialog: true });
  await page.keyboard.press('Escape');

  await choosePicture(page);
  await check('settings with a chosen picture');
  await page.getByRole('button', { name: 'Save picture' }).click();
  await expect(page.getByText('Picture saved.').first()).toBeVisible();
  await check('settings with a saved picture');
  await page.getByRole('button', { name: 'Remove picture' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('remove picture dialog', { dialog: true });
}

test('no sideways scrolling at 360px', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await visitEveryScreen(page, baseURL, async (where, { dialog } = {}) => {
    await hasNoSidewaysScrolling(page, where);
    if (dialog) await dialogFits(page, where);
  });
});

test('accessibility scan finds no serious problems', async ({ page, baseURL }) => {
  await visitEveryScreen(page, baseURL, async (where) => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(', ')}`);
    expect(serious, where).toEqual([]);
  });
});

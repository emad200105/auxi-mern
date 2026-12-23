import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test } from 'vitest';
import { fakeServer, reply, sam } from '../../test/fakeServer.js';
import { renderApp } from '../../test/renderApp.jsx';

async function openApp(address) {
  renderApp(address);
  await screen.findByRole('navigation', { name: 'Main' });
}

beforeEach(() => {
  window.scrollTo.mockClear();
  fakeServer({ 'GET /api/account': reply(200, { account: sam }) });
});

test('the menu marks the current page', async () => {
  await openApp('/');
  expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('aria-current');
});

test('Home is not marked on other pages', async () => {
  await openApp('/settings');
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
});

test('opening the app leaves focus alone', async () => {
  await openApp('/');
  expect(document.body).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('changing page starts at the top of the new page', async () => {
  await openApp('/');
  expect(document.title).toBe('Home · Auxi');
  await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
  expect(document.title).toBe('Settings · Auxi');
  expect(screen.getByRole('main')).toHaveFocus();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('the skip link comes first and leads to the content', async () => {
  await openApp('/');
  await userEvent.tab();
  const skipLink = screen.getByRole('link', { name: 'Skip to content' });
  expect(skipLink).toHaveFocus();
  expect(skipLink).toHaveAttribute('href', `#${screen.getByRole('main').id}`);
});

test('on a phone, Study stands for its pages and lists them', async () => {
  await openApp('/study');
  const main = within(screen.getByRole('main'));
  expect(main.getByRole('link', { name: 'Notes' })).toHaveAttribute('href', '/notes');
  expect(main.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();

  await userEvent.click(main.getByRole('link', { name: 'Notes' }));
  const menu = within(screen.getByRole('navigation', { name: 'Main' }));
  expect(menu.getByRole('link', { name: 'Study' })).toHaveAttribute('aria-current', 'page');
  expect(menu.getByRole('link', { name: 'More' })).not.toHaveAttribute('aria-current');
});

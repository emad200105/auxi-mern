import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, expect, test } from 'vitest';
import { App } from '../App.jsx';

function openApp(address) {
  render(
    <MemoryRouter initialEntries={[address]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => window.scrollTo.mockClear());

test('the menu marks the current page', () => {
  openApp('/');
  expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Settings' })).not.toHaveAttribute('aria-current');
});

test('Home is not marked on other pages', () => {
  openApp('/settings');
  expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
});

test('opening the app leaves focus alone', () => {
  openApp('/');
  expect(document.body).toHaveFocus();
  expect(window.scrollTo).not.toHaveBeenCalled();
});

test('changing page starts at the top of the new page', async () => {
  openApp('/');
  expect(document.title).toBe('Home · Auxi');
  await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
  expect(document.title).toBe('Settings · Auxi');
  expect(screen.getByRole('main')).toHaveFocus();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('the skip link comes first and leads to the content', async () => {
  openApp('/');
  await userEvent.tab();
  const skipLink = screen.getByRole('link', { name: 'Skip to content' });
  expect(skipLink).toHaveFocus();
  expect(skipLink).toHaveAttribute('href', `#${screen.getByRole('main').id}`);
});

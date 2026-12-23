import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { failure, fakeServer, notLoggedIn, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const visitor = {
  ...sam,
  email: null,
  displayName: 'Demo student',
  hasPassword: false,
  demoEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
};
const inDemo = reply(200, { account: visitor });

test('the demo opens from the login page, and its banner ends it', async () => {
  fakeServer({
    'GET /api/account': notLoggedIn,
    'POST /api/demo': reply(201, { account: visitor }),
    'DELETE /api/demo': reply(204),
  });
  renderApp('/login');
  await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
  expect(await screen.findByRole('heading', { name: 'Hello, Demo student' })).toBeInTheDocument();
  const banner = within(screen.getByRole('region', { name: 'Demo' }));
  await userEvent.click(banner.getByRole('button', { name: 'End demo' }));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'End demo' }));
  expect(await screen.findByText(/^The demo is over, and everything/)).toBeInTheDocument();
});

test('a demo that cannot open says why', async () => {
  fakeServer({
    'GET /api/account': notLoggedIn,
    'POST /api/demo': failure(503, 'demo_full', 'All demos are in use.'),
  });
  renderApp('/register');
  await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
  expect(await screen.findByText('All demos are in use.')).toBeInTheDocument();
});

test('settings leave out what a demo cannot do, and offer sample pictures', async () => {
  const { requests } = fakeServer({
    'GET /api/account': inDemo,
    'PUT /api/demo/picture': reply(200, { account: { ...visitor, pictureUrl: '/demo/mug.svg' } }),
  });
  renderApp('/settings');
  await userEvent.click(await screen.findByRole('button', { name: 'Mug' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Mug' })).toHaveAttribute('aria-pressed', 'true'));
  expect(requests.at(-1).body).toEqual({ name: 'mug' });
  for (const name of ['Password', 'Log out', 'Delete account']) {
    expect(screen.queryByRole('heading', { name })).not.toBeInTheDocument();
  }
});

test('a real account has no banner', async () => {
  fakeServer({ 'GET /api/account': reply(200, { account: sam }) });
  renderApp('/');
  await screen.findByRole('heading', { name: 'Hello, Sam' });
  expect(screen.queryByRole('region', { name: 'Demo' })).not.toBeInTheDocument();
});

test('a new demo always opens at Home', async () => {
  fakeServer({ 'GET /api/account': notLoggedIn, 'POST /api/demo': reply(201, { account: visitor }) });
  const { address } = renderApp('/chat/old');
  await userEvent.click(await screen.findByRole('button', { name: 'Try the demo' }));
  await screen.findByRole('heading', { name: 'Hello, Demo student' });
  expect(address()).toBe('/');
});

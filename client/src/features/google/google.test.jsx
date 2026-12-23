import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { failure, fakeServer, notLoggedIn, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';
import { goTo } from '../../lib/goTo.js';

vi.mock('../../lib/goTo.js', () => ({ goTo: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

const available = { 'GET /api/google': reply(200, { isAvailable: true }) };
const loggedOut = { ...available, 'GET /api/account': notLoggedIn };
const url = 'https://accounts.google.com/x';

test('Google is offered only when the server has it', async () => {
  fakeServer({ 'GET /api/account': notLoggedIn });
  renderApp('/login');
  await screen.findByRole('button', { name: 'Try the demo' });
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
});

test('the button leaves for Google', async () => {
  fakeServer({ ...loggedOut, 'POST /api/google/login': reply(200, { url }) });
  renderApp('/login');
  await userEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
  await waitFor(() => expect(goTo).toHaveBeenCalledWith(url));
});

test('back from Google, the login page says what went wrong', async () => {
  fakeServer(loggedOut);
  renderApp('/login?google=email-taken');
  expect(await screen.findByText(/^Your email already has an account/)).toBeInTheDocument();
});

test('someone new chooses a name, starting with the one from Google', async () => {
  const { requests } = fakeServer({
    ...loggedOut,
    'GET /api/google/newcomer': reply(200, { email: 'nadia@gmail.com', name: 'Nadia' }),
    'POST /api/google/register': reply(201, { account: { ...sam, displayName: 'Nadia R' } }),
  });
  renderApp('/register/google');
  expect(await screen.findByText('nadia@gmail.com')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Display name'), ' R');
  await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByRole('heading', { name: 'Hello, Nadia R' })).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toMatchObject({ displayName: 'Nadia R' });
});

test('coming to that page too late says so', async () => {
  fakeServer({ ...loggedOut, 'GET /api/google/newcomer': failure(410, 'google_expired', 'That took too long.') });
  renderApp('/register/google');
  expect(await screen.findByText('That took too long.')).toBeInTheDocument();
});

test('settings lead to Google to connect it', async () => {
  fakeServer({
    ...available,
    'GET /api/account': reply(200, { account: sam }),
    'POST /api/google/connect': reply(200, { url }),
  });
  renderApp('/settings');
  await userEvent.click(await screen.findByRole('button', { name: 'Connect Google' }));
  await waitFor(() => expect(goTo).toHaveBeenCalledWith(url));
});

test('once connected, settings can disconnect it again', async () => {
  const { answers } = fakeServer({
    ...available,
    'GET /api/account': reply(200, { account: { ...sam, hasGoogle: true } }),
  });
  renderApp('/settings?google=connected');
  expect(await screen.findByText(/^Google is connected/, { selector: 'main *' })).toBeInTheDocument();
  answers['DELETE /api/google'] = () => {
    answers['GET /api/account'] = reply(200, { account: sam });
    return reply(204);
  };
  await userEvent.click(screen.getByRole('button', { name: 'Disconnect Google' }));
  expect(await screen.findByRole('button', { name: 'Connect Google' })).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.queryByText(/^Google is connected/, { selector: 'main *' })).not.toBeInTheDocument(),
  );
});

test('without a password, Google cannot be disconnected', async () => {
  const account = { ...sam, hasGoogle: true, hasPassword: false };
  fakeServer({ ...available, 'GET /api/account': reply(200, { account }) });
  renderApp('/settings');
  expect(await screen.findByText('You log in with Google.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Disconnect Google' })).not.toBeInTheDocument();
});

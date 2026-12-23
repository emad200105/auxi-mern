import { onlineManager, useQuery } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test } from 'vitest';
import {
  failure,
  fakeServer,
  notLoggedIn,
  offline,
  reply,
  sam,
} from '../../../test/fakeServer.js';
import { api, ApiError } from '../../lib/api.js';
import { renderApp } from '../../../test/renderApp.jsx';
import { useAccount } from './useAccount.js';

const unreachable = 'Could not reach Auxi. Check your connection and try again.';
const loggedOut = "You've been logged out. Log in to carry on.";
const samLoggedIn = reply(200, { account: sam });
const ann = { ...sam, id: '2', email: 'ann@example.com', displayName: 'Ann' };
const annLoggedIn = reply(200, { account: ann });

const button = (name) => screen.getByRole('button', { name });
const heading = (name) => screen.findByRole('heading', { level: 1, name });
const status = () => screen.getByRole('status');
// The announcement comes just after the message itself appears.
const expectStatus = (text) => waitFor(() => expect(status()).toHaveTextContent(text));

async function openLogin(answers) {
  const server = fakeServer({ 'GET /api/account': notLoggedIn, ...answers });
  const app = renderApp('/login');
  await heading('Log in');
  return { ...server, ...app };
}

async function openSettings(answers, account = sam, extra) {
  const server = fakeServer({ 'GET /api/account': reply(200, { account }), ...answers });
  const app = renderApp('/settings', extra);
  await heading('Settings');
  return { ...server, ...app };
}

async function logInAsSam() {
  await userEvent.type(screen.getByLabelText('Email'), 'sam@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'long enough');
  await userEvent.click(button('Log in'));
}

// An answer that only arrives when the test calls `arrive`.
function lateAnswer() {
  let resolve;
  const answer = () => new Promise((done) => (resolve = done));
  return { answer, arrive: (result) => act(async () => resolve(result)) };
}

function choosePicture() {
  const file = new File(['picture'], 'me.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText('Picture file'), { target: { files: [file] } });
  return screen.findByRole('button', { name: 'Save picture' });
}

async function savePicture() {
  await userEvent.click(await choosePicture());
}

async function saveName(name) {
  await userEvent.clear(screen.getByLabelText('Display name'));
  await userEvent.type(screen.getByLabelText('Display name'), name);
  await userEvent.click(button('Save profile'));
}

function showTabAgain() {
  act(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
}

describe('Opening the app', () => {
  test('shows a loading message until the account is known', async () => {
    let answer;
    const waiting = new Promise((resolve) => (answer = resolve));
    fakeServer({ 'GET /api/account': () => waiting });
    renderApp('/');
    await expectStatus('Opening Auxi');
    answer(samLoggedIn);
    expect(await heading('Hello, Sam')).toBeInTheDocument();
  });

  test('an unreachable server gives a retry, not the login page', async () => {
    const { answers } = fakeServer({ 'GET /api/account': offline });
    renderApp('/settings');
    expect(await screen.findByRole('alert')).toHaveTextContent(unreachable);
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();

    answers['GET /api/account'] = samLoggedIn;
    await userEvent.click(button('Try again'));
    expect(await heading('Settings')).toBeInTheDocument();
  });

  test('a logged-out visitor is sent to login, then back to the page they wanted', async () => {
    const { requests } = fakeServer({
      'GET /api/account': notLoggedIn,
      'POST /api/account/login': samLoggedIn,
    });
    const { address } = renderApp('/settings?from=menu#password');
    await heading('Log in');
    expect(address()).toBe('/login');
    expect(screen.queryByText(loggedOut)).not.toBeInTheDocument();

    await logInAsSam();
    await heading('Settings');
    expect(address()).toBe('/settings?from=menu#password');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(requests.at(-1).body).toEqual({ email: 'sam@example.com', password: 'long enough' });
  });

  test.each(['/login', '/register'])('someone logged in who opens %s goes to Home', async (page) => {
    fakeServer({ 'GET /api/account': samLoggedIn });
    const { address } = renderApp(page);
    await heading('Hello, Sam');
    expect(address()).toBe('/');
  });
});

describe('Login and registration', () => {
  test('when the server is unreachable the form keeps what was typed', async () => {
    await openLogin({ 'POST /api/account/login': offline });
    await logInAsSam();
    expect(await screen.findByRole('alert')).toHaveTextContent(unreachable);
    expect(screen.getByLabelText('Email')).toHaveValue('sam@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('long enough');
    expect(button('Log in')).toHaveFocus();
  });

  test('without any connection the form still answers', async () => {
    onlineManager.setOnline(false);
    try {
      await openLogin({ 'POST /api/account/login': offline });
      await logInAsSam();
      expect(await screen.findByRole('alert')).toHaveTextContent(unreachable);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  test('a wrong password stays on the login page without a logged-out message', async () => {
    const message = 'Email or password is incorrect';
    await openLogin({ 'POST /api/account/login': failure(401, 'wrong_login', message) });
    await logInAsSam();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText(loggedOut)).not.toBeInTheDocument();
  });

  test('pressing Enter twice sends the form once', async () => {
    let answer;
    const { requests } = await openLogin({
      'POST /api/account/login': () => new Promise((resolve) => (answer = resolve)),
    });
    await userEvent.type(screen.getByLabelText('Password'), 'long enough{Enter}{Enter}');
    answer(samLoggedIn);
    await heading('Hello, Sam');
    expect(requests.filter(({ method }) => method === 'POST')).toHaveLength(1);
  });

  test('the password can be shown and hidden', async () => {
    await openLogin();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    await userEvent.click(button('Show password'));
    expect(password).toHaveAttribute('type', 'text');
    await userEvent.click(button('Hide password'));
    expect(password).toHaveAttribute('type', 'password');
  });

  test('says that a forgotten password cannot be reset', async () => {
    await openLogin();
    expect(
      screen.getByText(
        "Auxi can't reset a forgotten password yet, so keep yours somewhere safe.",
      ),
    ).toBeInTheDocument();
  });

  test('registering sends the time zone and opens Home', async () => {
    const { requests } = await openLogin({
      'POST /api/account/register': reply(201, { account: sam }),
    });
    await userEvent.click(screen.getByRole('link', { name: 'Create an account' }));
    await heading('Create an account');
    await userEvent.type(screen.getByLabelText('Email'), 'sam@example.com');
    await userEvent.type(screen.getByLabelText('Display name'), 'Sam');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');
    await userEvent.click(button('Create account'));
    await heading('Hello, Sam');
    expect(requests.find(({ method }) => method === 'POST').body).toEqual({
      email: 'sam@example.com',
      displayName: 'Sam',
      password: 'long enough',
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });

  test('server field errors appear beside their fields', async () => {
    const taken = 'That display name is taken.';
    const short = 'Use at least 8 characters.';
    fakeServer({
      'GET /api/account': notLoggedIn,
      'POST /api/account/register': failure(409, 'name_taken', taken, {
        password: short,
        displayName: taken,
      }),
    });
    renderApp('/register');
    await heading('Create an account');
    await userEvent.type(screen.getByLabelText('Display name'), 'Sam');
    await userEvent.click(button('Create account'));

    const name = screen.getByLabelText('Display name');
    await waitFor(() => expect(name).toHaveAccessibleDescription(expect.stringContaining(taken)));
    // The first one on the page, whatever order the server used.
    expect(name).toHaveFocus();
    expect(name).toHaveValue('Sam');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Editing clears that field's error only, and the person stays in the field.
    await userEvent.type(name, 'my');
    expect(name).not.toHaveAttribute('aria-invalid');
    expect(name).toHaveFocus();
    expect(screen.getByText(short)).toBeInTheDocument();
  });
});

describe('Leaving', () => {
  test("logging out clears the previous person's data", async () => {
    const { answers, queryClient, address } = await openSettings({
      'POST /api/account/logout': reply(204),
    });
    queryClient.setQueryData(['notes'], ['private']);
    answers['GET /api/account'] = notLoggedIn;
    await userEvent.click(button('Log out'));
    await heading('Log in');
    expect(address()).toBe('/login');
    expect(queryClient.getQueryData(['notes'])).toBeUndefined();
    expect(JSON.stringify(queryClient.getQueryCache().getAll().map((q) => q.state.data))).not.toContain(
      'Sam',
    );
    expect(screen.queryByText(loggedOut)).not.toBeInTheDocument();
  });

  test('a failed log out says so and stays logged in', async () => {
    await openSettings({ 'POST /api/account/logout': offline });
    await userEvent.click(button('Log out'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `You're still logged in. ${unreachable}`,
    );
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  test('a session that ends mid-use returns to login', async () => {
    const { answers, queryClient } = await openSettings({
      'PATCH /api/account': notLoggedIn,
      'POST /api/account/login': samLoggedIn,
    });
    queryClient.setQueryData(['notes'], ['private']);
    answers['GET /api/account'] = notLoggedIn;
    await saveName('Sammy');
    await heading('Log in');
    await expectStatus(loggedOut);
    expect(queryClient.getQueryData(['notes'])).toBeUndefined();

    await logInAsSam();
    expect(await heading('Settings')).toBeInTheDocument();
  });

  test('a log out in another tab is noticed when this tab is shown again', async () => {
    const { answers } = await openSettings();
    answers['GET /api/account'] = notLoggedIn;
    showTabAgain();
    await heading('Log in');
    await expectStatus(loggedOut);
  });

  test('losing the connection while the tab is hidden does not close the page', async () => {
    const { answers, requests } = await openSettings();
    answers['GET /api/account'] = offline;
    showTabAgain();
    await waitFor(() => expect(requests).toHaveLength(2));
    await act(async () => {});
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});

describe('Profile', () => {
  test('saves the name and time zone, and says so', async () => {
    const saved = { ...sam, displayName: 'Sam Lee', timeZone: 'UTC' };
    const { requests } = await openSettings({
      'PATCH /api/account': reply(200, { account: saved }),
    });
    const name = screen.getByLabelText('Display name');
    await userEvent.clear(name);
    await userEvent.type(name, ' Sam  Lee ');
    await userEvent.selectOptions(screen.getByLabelText('Time zone'), 'UTC');
    await userEvent.click(button('Save profile'));
    await expectStatus('Profile saved.');
    expect(requests.at(-1).body).toEqual({ displayName: ' Sam  Lee ', timeZone: 'UTC' });
    // As the server tidied it, and also in the menu.
    expect(name).toHaveValue('Sam Lee');
    expect(within(screen.getByRole('main').parentElement).getAllByText('Sam Lee')).toHaveLength(2);
  });

  test('offers the saved time zone even if the browser does not list it', async () => {
    await openSettings({}, { ...sam, timeZone: 'US/Eastern' });
    expect(screen.getByLabelText('Time zone')).toHaveValue('US/Eastern');
    expect(screen.getByRole('option', { name: 'UTC' })).toBeInTheDocument();
  });

  const pickPicture = (file) =>
    fireEvent.change(screen.getByLabelText('Picture file'), { target: { files: [file] } });

  test('a new picture is shown first, then saved', async () => {
    const pictureUrl = '/uploads/new.webp';
    const { requests } = await openSettings({
      'PUT /api/account/picture': reply(200, { account: { ...sam, pictureUrl } }),
    });
    const file = new File(['picture'], 'me.png', { type: 'image/png' });
    pickPicture(file);
    const save = await screen.findByRole('button', { name: 'Save picture' });
    expect(document.querySelector('main img').src).toMatch(/^data:image\/png/);
    expect(requests).toHaveLength(1);

    await userEvent.click(save);
    await expectStatus('Picture saved.');
    expect(requests.at(-1).body.get('picture')).toEqual(file);
    expect(document.querySelector('main img')).toHaveAttribute('src', pictureUrl);
    expect(button('Choose picture')).toHaveFocus();
  });

  test.each([
    ['a file that is not a picture', 'notes.pdf', 'application/pdf', 1, 'Choose a JPG, PNG, WebP or GIF picture.'],
    ['a picture that is too large', 'me.png', 'image/png', 5 * 1024 * 1024 + 1, 'Choose a picture of at most 5 MB and 40 megapixels.'],
  ])('%s is refused before it is sent', async (_, name, type, size, message) => {
    const { requests } = await openSettings();
    pickPicture(new File([new Uint8Array(size)], name, { type }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('button', { name: 'Save picture' })).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  test('removing the picture asks first', async () => {
    const { requests } = await openSettings(
      { 'DELETE /api/account/picture': samLoggedIn },
      { ...sam, pictureUrl: '/uploads/old.webp' },
    );
    await userEvent.click(button('Remove picture'));
    const dialog = within(screen.getByRole('dialog', { name: 'Remove your picture?' }));
    await userEvent.click(dialog.getByRole('button', { name: 'Keep picture' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);

    await userEvent.click(button('Remove picture'));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove picture' }),
    );
    await expectStatus('Picture removed.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('main img')).not.toBeInTheDocument();
    expect(button('Choose picture')).toHaveFocus();
  });

  test('a picture that could not be removed says so in the dialog', async () => {
    await openSettings(
      { 'DELETE /api/account/picture': offline },
      { ...sam, pictureUrl: '/uploads/old.webp' },
    );
    await userEvent.click(button('Remove picture'));
    const dialog = within(screen.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: 'Remove picture' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(unreachable);
  });

  test('only what was changed is sent', async () => {
    const { requests } = await openSettings({
      'PATCH /api/account': reply(200, { account: { ...sam, timeZone: 'UTC' } }),
    });
    await userEvent.selectOptions(screen.getByLabelText('Time zone'), 'UTC');
    await userEvent.click(button('Save profile'));
    await expectStatus('Profile saved.');
    expect(requests.at(-1).body).toEqual({ timeZone: 'UTC' });
  });

  test('a rename made elsewhere is shown and not undone', async () => {
    const renamed = { ...sam, displayName: 'Samuel' };
    const { answers, requests } = await openSettings({
      'PATCH /api/account': reply(200, { account: { ...renamed, timeZone: 'UTC' } }),
    });
    answers['GET /api/account'] = reply(200, { account: renamed });
    showTabAgain();
    await waitFor(() => expect(screen.getByLabelText('Display name')).toHaveValue('Samuel'));
    await userEvent.selectOptions(screen.getByLabelText('Time zone'), 'UTC');
    await userEvent.click(button('Save profile'));
    await expectStatus('Profile saved.');
    expect(requests.at(-1).body).toEqual({ timeZone: 'UTC' });
  });

  test('saving without a change says so and sends nothing', async () => {
    const { requests } = await openSettings();
    await userEvent.click(button('Save profile'));
    await expectStatus('Nothing has changed.');
    expect(requests).toHaveLength(1);
  });

  test('text typed after submitting is kept, and not called saved', async () => {
    const save = lateAnswer();
    await openSettings({ 'PATCH /api/account': save.answer });
    await saveName('Sammy');
    await userEvent.type(screen.getByLabelText('Display name'), ' Lee');
    await save.arrive(reply(200, { account: { ...sam, displayName: 'Sammy' } }));
    await waitFor(() => expect(button('Save profile')).not.toHaveAttribute('aria-busy'));
    expect(screen.getByText('Sammy', { selector: 'main strong' })).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveValue('Sammy Lee');
    expect(status()).not.toHaveTextContent('Profile saved.');
  });
});

describe('Answers that arrive late', () => {
  const picture = reply(200, { account: { ...sam, pictureUrl: '/uploads/new.webp' } });
  const samLeaves = async (answers) => {
    answers['GET /api/account'] = notLoggedIn;
    await userEvent.click(button('Log out'));
    await heading('Log in');
  };
  const annLogsIn = async (answers) => {
    answers['POST /api/account/login'] = annLoggedIn;
    answers['GET /api/account'] = annLoggedIn;
    await logInAsSam();
    await screen.findAllByText('Ann');
  };

  test.each([
    ['picture', 'PUT /api/account/picture', savePicture],
    ['name', 'PATCH /api/account', () => saveName('Sammy')],
  ])('a %s saved after logging out does not bring the person back', async (_, request, save) => {
    const late = lateAnswer();
    const { answers } = await openSettings({
      [request]: late.answer,
      'POST /api/account/logout': reply(204),
    });
    await save();
    await samLeaves(answers);
    await late.arrive(picture);
    await act(async () => {});
    expect(await heading('Log in')).toBeInTheDocument();
  });

  test.each([
    ['a save', picture],
    ['a refusal', notLoggedIn],
  ])('%s from the previous login does not touch the next person', async (_, result) => {
    const late = lateAnswer();
    const { answers, queryClient } = await openSettings({
      'PUT /api/account/picture': late.answer,
      'POST /api/account/logout': reply(204),
    });
    await savePicture();
    await samLeaves(answers);
    await annLogsIn(answers);
    queryClient.setQueryData(['notes'], ["Ann's"]);
    await late.arrive(result);
    // Time for a wrong change to show.
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(await heading('Hello, Ann')).toBeInTheDocument();
    expect(queryClient.getQueryData(['notes'])).toEqual(["Ann's"]);
  });

  test('a late 401 from before a password change does not end the login', async () => {
    const late = lateAnswer();
    const { requests } = await openSettings({
      'PATCH /api/account': late.answer,
      'PUT /api/account/password': reply(204),
    });
    await saveName('Sammy');
    await userEvent.type(screen.getByLabelText('New password'), 'even longer');
    await userEvent.click(button('Change password'));
    await expectStatus('Password changed.');
    const before = requests.length;

    await late.arrive(notLoggedIn);
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Please try again.');
    expect(requests.slice(before).map(({ path }) => path)).toEqual(['/api/account']);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveValue('Sammy');
  });

  test('data refused by mistake does not say to log in while the account is checked', async () => {
    function Notes() {
      const { account } = useAccount();
      const { error } = useQuery({
        queryKey: ['notes'],
        queryFn: () => api('/notes'),
        // Like a real page, which only opens once someone is logged in.
        enabled: Boolean(account),
      });
      return error && <p>Notes: {error.message}</p>;
    }
    const notes = lateAnswer();
    const check = lateAnswer();
    const { answers, requests } = await openSettings(
      { 'GET /api/notes': notes.answer },
      sam,
      <Notes />,
    );
    answers['GET /api/account'] = check.answer;
    const before = requests.length;

    await notes.arrive(notLoggedIn);
    const message = 'Notes: That did not work. Please try again.';
    expect(await screen.findByText(/^Notes:/)).toHaveTextContent(message);
    expect(requests.slice(before).map(({ path }) => path)).toEqual(['/api/account']);

    await check.arrive(samLoggedIn);
    expect(screen.getByText(/^Notes:/)).toHaveTextContent(message);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  test('many 401s at once lead to one account check', async () => {
    const check = lateAnswer();
    const { answers, requests, queryClient } = await openSettings();
    answers['GET /api/account'] = check.answer;
    const refused = async () => {
      throw new ApiError({ status: 401, code: 'not_logged_in', message: 'Please log in' });
    };
    await act(() =>
      Promise.all(
        ['notes', 'tasks', 'decks'].map((name) =>
          queryClient.prefetchQuery({ queryKey: [name], queryFn: refused }),
        ),
      ),
    );
    expect(requests).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();

    await check.arrive(notLoggedIn);
    await heading('Log in');
    await expectStatus(loggedOut);
    expect(requests).toHaveLength(2);
  });

  test('a 401 followed by an unreachable server does not log out', async () => {
    const { answers, requests } = await openSettings({ 'PATCH /api/account': notLoggedIn });
    answers['GET /api/account'] = offline;
    await saveName('Sammy');
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Please try again.');
    expect(requests).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });

  test("an answer for someone else's account clears the previous person's data", async () => {
    const { queryClient } = await openSettings({ 'PUT /api/account/picture': annLoggedIn });
    queryClient.setQueryData(['notes'], ["Sam's"]);
    await savePicture();
    await screen.findAllByText('Ann');
    expect(queryClient.getQueryData(['notes'])).toBeUndefined();
  });

  test('text typed by one person is not shown to the next', async () => {
    const { answers } = await openSettings();
    await userEvent.type(screen.getByLabelText('Display name'), 'my');
    expect(screen.getByLabelText('Display name')).toHaveValue('Sammy');

    // Another tab logged in as Ann.
    answers['GET /api/account'] = annLoggedIn;
    showTabAgain();
    await screen.findByText('Ann', { selector: 'main strong' });
    expect(screen.getByLabelText('Display name')).toHaveValue('Ann');
  });

  test('a picture answer does not put an older name back', async () => {
    const late = lateAnswer();
    await openSettings({
      'PUT /api/account/picture': late.answer,
      'PATCH /api/account': reply(200, { account: { ...sam, displayName: 'Sammy' } }),
    });
    await savePicture();
    await saveName('Sammy');
    await expectStatus('Profile saved.');
    await late.arrive(picture);
    await expectStatus('Picture saved.');
    expect(screen.getByText('Sammy', { selector: 'main strong' })).toBeInTheDocument();
    expect(document.querySelector('main img')).toHaveAttribute('src', '/uploads/new.webp');
  });

  test('a name answer does not put an older picture back', async () => {
    const late = lateAnswer();
    await openSettings({
      'PATCH /api/account': late.answer,
      'PUT /api/account/picture': picture,
    });
    await saveName('Sammy');
    await savePicture();
    await expectStatus('Picture saved.');
    await late.arrive(reply(200, { account: { ...sam, displayName: 'Sammy' } }));
    expect(await screen.findByText('Sammy', { selector: 'main strong' })).toBeInTheDocument();
    expect(document.querySelector('main img')).toHaveAttribute('src', '/uploads/new.webp');
  });

  async function deleteWhileTabCheckFails() {
    const late = lateAnswer();
    const app = await openSettings({ 'DELETE /api/account': late.answer });
    await userEvent.click(button('Delete account'));
    await userEvent.type(screen.getByLabelText('Your display name'), 'Sam{Enter}');
    app.answers['GET /api/account'] = notLoggedIn;
    showTabAgain();
    await heading('Log in');
    await expectStatus(loggedOut);
    return { ...app, late };
  }

  test('login says the account was deleted, even if a check answered first', async () => {
    const { late, requests } = await deleteWhileTabCheckFails();
    await late.arrive(reply(204));
    await expectStatus('Your account has been deleted.');

    // A later check finds nobody either, and has nothing new to say.
    const before = requests.length;
    showTabAgain();
    await waitFor(() => expect(requests).toHaveLength(before + 1));
    await act(async () => {});
    await expectStatus('Your account has been deleted.');
  });

  test('a delete that is refused late does not log out the next person', async () => {
    const { late, answers } = await deleteWhileTabCheckFails();
    await annLogsIn(answers);
    await late.arrive(notLoggedIn);
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(screen.getAllByText('Ann').length).toBeGreaterThan(0);
  });

  test('after a late log out answer the server is asked who is logged in', async () => {
    const late = lateAnswer();
    const { answers, requests } = await openSettings({ 'POST /api/account/logout': late.answer });
    await userEvent.click(button('Log out'));
    answers['GET /api/account'] = notLoggedIn;
    showTabAgain();
    await heading('Log in');
    await annLogsIn(answers);
    const before = requests.length;
    await late.arrive(reply(204));
    await waitFor(() => expect(requests).toHaveLength(before + 1));
    await act(async () => {});
    expect(screen.getAllByText('Ann').length).toBeGreaterThan(0);
  });

  test('a cancelled account check does not clear anything', async () => {
    const late = lateAnswer();
    const { answers, queryClient, requests } = await openSettings();
    queryClient.setQueryData(['notes'], ["Sam's"]);
    answers['GET /api/account'] = late.answer;
    showTabAgain();
    await waitFor(() => expect(requests).toHaveLength(2));
    await act(() => queryClient.cancelQueries({ queryKey: ['account'] }));
    await late.arrive(notLoggedIn);
    expect(queryClient.getQueryData(['notes'])).toEqual(["Sam's"]);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});

describe('Password', () => {
  test('changing it empties the form and says so', async () => {
    const { requests } = await openSettings({ 'PUT /api/account/password': reply(204) });
    await userEvent.type(screen.getByLabelText('Current password'), 'long enough');
    await userEvent.type(screen.getByLabelText('New password'), 'even longer');
    await userEvent.click(button('Change password'));
    await expectStatus('Password changed.');
    expect(requests.find(({ method }) => method === 'PUT').body).toEqual({
      currentPassword: 'long enough',
      newPassword: 'even longer',
    });
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  test('is confirmed even if the person kept typing', async () => {
    const change = lateAnswer();
    await openSettings({ 'PUT /api/account/password': change.answer });
    await userEvent.type(screen.getByLabelText('Current password'), 'long enough');
    await userEvent.type(screen.getByLabelText('New password'), 'even longer{Enter}');
    await userEvent.type(screen.getByLabelText('New password'), 'x');
    await change.arrive(reply(204));
    await expectStatus('Password changed.');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  test('a wrong current password does not log the person out', async () => {
    const message = 'That is not your current password.';
    await openSettings({
      'PUT /api/account/password': failure(400, 'wrong_password', message, {
        currentPassword: message,
      }),
    });
    await userEvent.type(screen.getByLabelText('Current password'), 'wrong');
    await userEvent.click(button('Change password'));
    const current = screen.getByLabelText('Current password');
    await waitFor(() => expect(current).toHaveAccessibleDescription(message));
    expect(current).toHaveFocus();
  });

  test('an account without a password gets a sentence instead of the form', async () => {
    await openSettings({}, { ...sam, hasPassword: false });
    const panel = within(screen.getByRole('region', { name: 'Password' }));
    expect(panel.getByText('Your account has no password. You log in with Google.')).toBeInTheDocument();
    expect(panel.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Deleting the account', () => {
  const openDialog = async () => {
    await userEvent.click(button('Delete account'));
    return within(screen.getByRole('dialog', { name: 'Delete your account?' }));
  };

  test('delete stays disabled until the display name matches', async () => {
    await openSettings({}, { ...sam, displayName: 'Sam Lee' });
    const dialog = await openDialog();
    expect(
      dialog.getByText(
        "This permanently deletes your account and everything in it. It can't be undone.",
      ),
    ).toBeInTheDocument();
    const confirm = dialog.getByRole('button', { name: 'Delete my account' });
    const name = dialog.getByLabelText('Your display name');
    expect(confirm).toBeDisabled();
    await userEvent.type(name, 'sam lee');
    expect(confirm).toBeDisabled();
    await userEvent.clear(name);
    await userEvent.type(name, ' Sam  Lee ');
    expect(confirm).toBeEnabled();
  });

  test('the dialog stays open while deleting, then login says it is done', async () => {
    let answer;
    const { answers, requests } = await openSettings({
      'DELETE /api/account': () => new Promise((resolve) => (answer = resolve)),
    });
    const dialog = await openDialog();
    await userEvent.type(dialog.getByLabelText('Your display name'), 'Sam');
    await userEvent.type(dialog.getByLabelText('Password'), 'long enough');
    await userEvent.click(dialog.getByRole('button', { name: 'Delete my account' }));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(requests.at(-1).body).toEqual({ displayName: 'Sam', password: 'long enough' });

    answers['GET /api/account'] = notLoggedIn;
    answer(reply(204));
    await heading('Log in');
    await expectStatus('Your account has been deleted.');
  });

  test('a wrong password is shown in the dialog', async () => {
    const message = 'That is not your password.';
    await openSettings({
      'DELETE /api/account': failure(400, 'wrong_password', message, { password: message }),
    });
    const dialog = await openDialog();
    await userEvent.type(dialog.getByLabelText('Your display name'), 'Sam{Enter}');
    const password = dialog.getByLabelText('Password');
    await waitFor(() => expect(password).toHaveAccessibleDescription(message));
    expect(password).toHaveFocus();
  });

  test('an account without a password is not asked for one', async () => {
    await openSettings({}, { ...sam, hasPassword: false });
    const dialog = await openDialog();
    expect(dialog.queryByLabelText('Password')).not.toBeInTheDocument();
  });
});

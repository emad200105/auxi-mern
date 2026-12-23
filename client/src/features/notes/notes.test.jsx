import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { failure, fakeServer, notLoggedIn, offline, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const graphs = {
  id: 'n1',
  title: 'Graphs',
  text: 'BFS uses a queue',
  shared: false,
  editedAt: '2026-12-23T10:00:00.000Z',
};
const listed = { ...graphs, excerpt: graphs.text };
const listOf = (...notes) => reply(200, { notes, count: notes.length });
const all = 'GET /api/notes?search=&skip=0';

const button = (name) => screen.getByRole('button', { name });
const heading = (name) => screen.findByRole('heading', { level: 1, name });
const link = (name) => screen.getByRole('link', { name });
const inPage = (text) => screen.findByText(text, { selector: 'main *' });

async function open(address, answers, title) {
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    [all]: listOf(listed),
    'GET /api/notes/n1': reply(200, { note: graphs }),
    ...answers,
  });
  const app = renderApp(address);
  await heading(title);
  return { ...server, ...app };
}

test('the list shows each note, and whether it is shared', async () => {
  await open('/notes', { [all]: listOf({ ...listed, shared: true }) }, 'Notes');
  const item = await screen.findByRole('link', { name: /Graphs/ });
  expect(item).toHaveTextContent('BFS uses a queue');
  expect(item).toHaveTextContent('Shared');
  expect(item).toHaveAttribute('href', '/notes/n1');
});

test('no notes yet, and no note with the searched words, say so', async () => {
  await open('/notes', { [all]: listOf(), 'GET /api/notes?search=xyz&skip=0': listOf() }, 'Notes');
  expect(await screen.findByText(/^No notes yet/)).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText('Search'), 'xyz');
  expect(await screen.findByText('No note has these words.')).toBeInTheDocument();
});

test('typing a search asks once, after a pause', async () => {
  const { requests } = await open('/notes', { 'GET /api/notes?search=graph&skip=0': listOf(listed) }, 'Notes');
  await userEvent.type(screen.getByLabelText('Search'), 'graph');
  await waitFor(() =>
    expect(requests.filter(({ path }) => path.includes('search=g')).map(({ path }) => path)).toEqual([
      '/api/notes?search=graph&skip=0',
    ]),
  );
});

test('a long list loads in parts', async () => {
  const part = (from, length) =>
    reply(200, {
      notes: Array.from({ length }, (_, i) => ({ ...listed, id: `n${from + i}` })),
      count: 60,
    });
  await open('/notes', { [all]: part(0, 50), 'GET /api/notes?search=&skip=50': part(50, 10) }, 'Notes');
  const items = () => within(screen.getByRole('list', { name: 'Notes' })).getAllByRole('listitem');
  await userEvent.click(await screen.findByRole('button', { name: 'Show more notes' }));
  await waitFor(() => expect(items()).toHaveLength(60));
  expect(screen.queryByRole('button', { name: 'Show more notes' })).not.toBeInTheDocument();
});

test('a new note is private unless chosen otherwise, and opens once saved', async () => {
  const { address, requests } = await open(
    '/notes/new',
    { 'POST /api/notes': reply(201, { note: graphs }) },
    'New note',
  );
  await userEvent.type(screen.getByLabelText('Title'), 'Graphs');
  await userEvent.type(screen.getByLabelText('Note'), 'One{Enter}two');
  expect(screen.getByLabelText('Share with followers')).not.toBeChecked();
  await userEvent.click(button('Save note'));

  await heading('Graphs');
  expect(address()).toBe('/notes/n1');
  expect(await inPage('Note saved.')).toBeInTheDocument();
  expect(requests.find(({ method }) => method === 'POST').body).toEqual({
    title: 'Graphs',
    text: 'One\ntwo',
    shared: false,
  });
});

test('changing a note saves what was changed, and a failure keeps the text', async () => {
  const { answers, requests } = await open('/notes/n1', { 'PATCH /api/notes/n1': offline }, 'Graphs');
  await userEvent.type(screen.getByLabelText('Note'), '!');
  await userEvent.click(screen.getByLabelText('Share with followers'));
  await userEvent.click(button('Save note'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach Auxi.');
  expect(screen.getByLabelText('Note')).toHaveValue('BFS uses a queue!');

  answers['PATCH /api/notes/n1'] = (body) => reply(200, { note: { ...graphs, ...body } });
  await userEvent.click(button('Save note'));
  expect(await inPage('Note saved.')).toBeInTheDocument();
  expect(requests.findLast(({ method }) => method === 'PATCH').body).toEqual({
    text: 'BFS uses a queue!',
    shared: true,
  });
});

test('unsaved text is back after visiting another page, and only then', async () => {
  await open('/notes/n1', {}, 'Graphs');
  await userEvent.type(screen.getByLabelText('Note'), ' and more');
  await userEvent.click(link('Settings'));
  await heading('Settings');
  await userEvent.click(link('Notes'));
  await userEvent.click(await screen.findByRole('link', { name: /Graphs/ }));

  expect(await screen.findByLabelText('Note')).toHaveValue('BFS uses a queue and more');
  expect(await inPage('Your unsaved changes are back.')).toBeInTheDocument();

  await userEvent.clear(screen.getByLabelText('Note'));
  await userEvent.type(screen.getByLabelText('Note'), 'BFS uses a queue');
  await userEvent.click(link('All notes'));
  await userEvent.click(await screen.findByRole('link', { name: /Graphs/ }));
  expect(await screen.findByLabelText('Note')).toHaveValue('BFS uses a queue');
  expect(screen.queryByText('Your unsaved changes are back.')).not.toBeInTheDocument();
});

test('the browser asks before closing the tab only with unsaved text', async () => {
  await open('/notes/n1', {}, 'Graphs');
  const leave = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  expect(leave()).toBe(true);
  await userEvent.type(screen.getByLabelText('Note'), '!');
  expect(leave()).toBe(false);
});

test('unsaved text never reaches the next person', async () => {
  const ann = { ...sam, id: '2', displayName: 'Ann' };
  const { answers } = await open('/notes/new', {}, 'New note');
  await userEvent.type(screen.getByLabelText('Note'), 'Secret');
  await userEvent.click(link('Home'));
  answers['GET /api/account'] = reply(200, { account: ann });
  await act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
  await heading('Hello, Ann');

  await userEvent.click(link('Notes'));
  await userEvent.click(link('New note'));
  expect(screen.getByLabelText('Note')).toHaveValue('');
});

test('deleting asks first', async () => {
  const { address } = await open('/notes/n1', { 'DELETE /api/notes/n1': reply(204) }, 'Graphs');
  await userEvent.click(button('Delete note'));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete note' }));
  await heading('Notes');
  expect(address()).toBe('/notes');
  expect(await inPage('Note deleted.')).toBeInTheDocument();
});

test('a note that is gone says so', async () => {
  fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/notes/n1': failure(404, 'not_found', 'Not found'),
  });
  renderApp('/notes/n1');
  expect(await screen.findByText("This note doesn't exist any more.")).toBeInTheDocument();
});

const lookAgain = () =>
  act(async () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));

test('a change from another device appears, and sharing does not undo it', async () => {
  const { answers, requests, queryClient } = await open('/notes/n1', {}, 'Graphs');
  const newer = { ...graphs, text: 'Newer text' };
  answers['GET /api/notes/n1'] = reply(200, { note: newer });
  await act(async () => queryClient.invalidateQueries({ queryKey: ['notes'] }));
  await waitFor(() => expect(screen.getByLabelText('Note')).toHaveValue('Newer text'));

  answers['PATCH /api/notes/n1'] = (body) => reply(200, { note: { ...newer, ...body } });
  await userEvent.click(screen.getByLabelText('Share with followers'));
  await userEvent.click(button('Save note'));
  expect(await inPage('Note saved.')).toBeInTheDocument();
  expect(requests.findLast(({ method }) => method === 'PATCH').body).toEqual({ shared: true });
});

test('unsaved text survives a login that ended by itself, for the same person', async () => {
  const { answers } = await open('/notes/new', {}, 'New note');
  await userEvent.type(screen.getByLabelText('Note'), 'Long text');
  answers['GET /api/account'] = notLoggedIn;
  await lookAgain();
  await heading('Log in');
  answers['POST /api/account/login'] = reply(200, { account: sam });
  answers['GET /api/account'] = reply(200, { account: sam });
  await userEvent.type(screen.getByLabelText('Email'), 'sam@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'password123');
  await userEvent.click(button('Log in'));
  await heading('New note');
  expect(screen.getByLabelText('Note')).toHaveValue('Long text');
});

test('unsaved text on screen does not reach someone who logs in from another tab', async () => {
  const { answers, queryClient } = await open('/notes/new', {}, 'New note');
  await userEvent.type(screen.getByLabelText('Note'), 'Secret');
  answers['GET /api/account'] = reply(200, { account: { ...sam, id: '2', displayName: 'Ann' } });
  await lookAgain();
  await waitFor(() => expect(screen.getByLabelText('Note')).toHaveValue(''));
  await userEvent.click(link('Home'));
  await userEvent.click(link('Notes'));
  await userEvent.click(link('New note'));
  expect(screen.getByLabelText('Note')).toHaveValue('');
  expect(queryClient.getQueryData(['draft', '2', 'note new'])).toBeUndefined();
});

test('leaving while a new note is being saved does not bring it back', async () => {
  let answer;
  await open('/notes/new', { 'POST /api/notes': () => new Promise((resolve) => (answer = resolve)) }, 'New note');
  await userEvent.type(screen.getByLabelText('Title'), 'Graphs');
  await userEvent.click(button('Save note'));
  await userEvent.click(link('All notes'));
  await heading('Notes');
  await act(async () => answer(reply(201, { note: graphs })));
  await userEvent.click(link('New note'));
  expect(screen.getByLabelText('Title')).toHaveValue('');
});

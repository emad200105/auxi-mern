import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { failure, fakeServer, reply, sam } from '../../../test/fakeServer.js';
import { renderApp } from '../../../test/renderApp.jsx';

const ann = { id: 'a1', name: 'Ann', pictureUrl: null, points: 30 };
const me = { id: '1', name: 'Sam', pictureUrl: null, points: 10 };
const profile = (changes) =>
  reply(200, { person: { ...ann, followerCount: 1, followingCount: 2, isFollowing: false, isSelf: false, ...changes } });
const button = (name) => screen.getByRole('button', { name });
const heading = (name) => screen.findByRole('heading', { level: 1, name });

function open(address, answers) {
  const server = fakeServer({ 'GET /api/account': reply(200, { account: sam }), ...answers });
  return { ...server, ...renderApp(address) };
}

test('the ranking shows places and marks yourself, for those you follow or everyone', async () => {
  const ranked = (people, own) => reply(200, { people, own });
  open('/people', {
    'GET /api/people/ranking?of=following': ranked([{ rank: 1, person: me, isSelf: true }], { rank: 1, points: 10 }),
    'GET /api/people/ranking?of=everyone': ranked([{ rank: 1, person: ann, isSelf: false }], { rank: 140, points: 10 }),
  });
  const items = async () => within(await screen.findByRole('list', { name: 'Ranking' })).getAllByRole('listitem');
  expect((await items())[0]).toHaveTextContent('1SSamYou, 10 points');
  await userEvent.click(button('Everyone'));
  await waitFor(async () => expect((await items())[0]).toHaveTextContent('1AAnn30 points'));
  expect(screen.getByText('Your place: 140, with 10 points.')).toBeInTheDocument();
});

test('searching finds people and leads to their page', async () => {
  const { requests } = open('/people', { 'GET /api/people?search=an': reply(200, { people: [ann] }) });
  await userEvent.type(await screen.findByLabelText('Display name'), 'an');
  const list = await screen.findByRole('list', { name: 'People found' });
  expect(within(list).getByRole('link', { name: /Ann/ })).toHaveAttribute('href', '/people/a1');
  expect(requests.filter(({ path }) => path.includes('search='))).toHaveLength(1);
});

test('following opens the shared notes', async () => {
  const { answers } = open('/people/a1', {
    'GET /api/people/a1': profile(),
    'PUT /api/people/a1/follow': reply(204),
    'GET /api/people/a1/notes?skip=0': reply(200, { notes: [{ id: 'n1', title: 'Graphs', excerpt: 'BFS' }], count: 1 }),
    'GET /api/people/a1/notes/n1': reply(200, { note: { id: 'n1', title: 'Graphs', text: 'BFS\nDFS' } }),
  });
  await heading('Ann');
  expect(screen.getByText('30 points, 1 follower, following 2')).toBeInTheDocument();
  expect(screen.getByText('Follow Ann to read the notes they share.')).toBeInTheDocument();
  answers['GET /api/people/a1'] = profile({ isFollowing: true });
  await userEvent.click(button('Follow'));
  expect(await screen.findByRole('button', { name: 'Unfollow' })).toBeInTheDocument();
  await userEvent.click(await screen.findByRole('link', { name: /Graphs/ }));
  await heading('Graphs');
  expect(screen.getByText(/BFS\s+DFS/)).toBeInTheDocument();
});

test('blocking asks first and can be ended in Settings', async () => {
  const { answers, requests } = open('/people/a1', {
    'GET /api/people/a1': profile(),
    'PUT /api/people/a1/block': reply(204),
    'DELETE /api/people/a1/block': () => {
      answers['GET /api/people/blocked'] = reply(200, { people: [] });
      return reply(204);
    },
  });
  await heading('Ann');
  await userEvent.click(button('Block'));
  expect(requests.some(({ method }) => method === 'PUT')).toBe(false);
  answers['GET /api/people/blocked'] = reply(200, { people: [ann] });
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Block' }));
  await heading('People');
  await userEvent.click(screen.getByRole('link', { name: 'Settings' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Unblock Ann' }));
  expect(await screen.findByText('You have not blocked anyone.')).toBeInTheDocument();
});

test('your own page has no Follow or Block', async () => {
  open('/people/1', {
    'GET /api/people/1': profile({ ...me, isSelf: true }),
    'GET /api/people/1/notes?skip=0': reply(200, { notes: [], count: 0 }),
  });
  await heading('Sam');
  expect(await screen.findByText('No shared notes yet.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Follow|Block/ })).not.toBeInTheDocument();
});

test.each([
  ['/people/a1', 'This person cannot be found.', 'not_found'],
  ['/people/a1/notes/n1', 'This note is not shared with you.', 'not_following'],
])('%s that may not be seen says so', async (address, text, code) => {
  open(address, { [`GET /api${address}`]: failure(404, code, 'No') });
  expect(await screen.findByText(text)).toBeInTheDocument();
});

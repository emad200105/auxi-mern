import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { failure, fakeServer, notLoggedIn, offline, reply, sam } from '../../../test/fakeServer.js';
import { fakeSocket } from '../../../test/fakeSocket.js';
import { renderApp } from '../../../test/renderApp.jsx';

const ann = { id: 'a1', name: 'Ann', pictureUrl: null, points: 3, isOnline: true };
const message = (id, changes) => ({
  id,
  text: `Text ${id}`,
  isOwn: false,
  isDeleted: false,
  isRead: true,
  createdAt: '2020-01-05T10:00:00.000Z',
  ...changes,
});
const button = (name) => screen.getByRole('button', { name });
const log = () => within(screen.getByRole('log'));
const box = () => screen.getByRole('textbox', { name: 'Message to Ann' });

beforeEach(() => {
  window.matchMedia = () => ({ matches: true });
});
afterEach(() => {
  delete window.matchMedia;
});

// A server that keeps the messages, newest first, and what has been sent to it.
async function openChat({ messages = [], address = '/chat/a1', ...answers } = {}) {
  const store = { messages };
  const chat = () => reply(200, { person: ann, messages: store.messages, hasMore: false });
  const server = fakeServer({
    'GET /api/account': reply(200, { account: sam }),
    'GET /api/chats/a1': chat,
    'POST /api/chats/a1': ({ text, clientId }) => {
      store.messages = [message(`m${text}`, { text, clientId, isOwn: true }), ...store.messages];
      return reply(201, { message: store.messages[0] });
    },
    'PUT /api/chats/a1/read': reply(204),
    ...answers,
  });
  const app = renderApp(address);
  if (address === '/chat/a1') await screen.findByRole('heading', { level: 1, name: 'Ann' });
  return { ...server, ...app, store };
}
const posts = ({ requests }) => requests.filter(({ method }) => method === 'POST');

test('the list shows the last message and what is unread, and the menu counts it', async () => {
  await openChat({
    address: '/chat',
    'GET /api/chats': reply(200, {
      chats: [
        { person: ann, lastMessage: message('1'), unreadCount: 2 },
        { person: { ...ann, id: 'b1', name: 'Bob', isOnline: false }, lastMessage: message('2', { isOwn: true }), unreadCount: 0 },
      ],
    }),
  });
  const items = within(await screen.findByRole('list', { name: 'Chats' })).getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('Ann Jan 5, 2020 Text 1 Online 2 unread');
  expect(items[1]).toHaveTextContent('Bob Jan 5, 2020 You: Text 2');
  expect(screen.getByRole('link', { name: 'Chat 2 unread' })).toBeInTheDocument();
});

test('messages are in their order, and a deleted one says so', async () => {
  await openChat({ messages: [message('2', { isOwn: true, isDeleted: true, text: '' }), message('1')] });
  const items = log().getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('Ann: Text 1');
  expect(items[1]).toHaveTextContent('You: Message deleted');
  expect(screen.queryByRole('button', { name: 'Delete message' })).not.toBeInTheDocument();
});

test('Enter sends, Shift and Enter begins a line, and nothing empty goes out', async () => {
  const server = await openChat();
  await userEvent.type(box(), ' {Enter}');
  await userEvent.type(box(), 'One{Shift>}{Enter}{/Shift}two{Enter}');
  await waitFor(() => expect(screen.queryByText('Sending')).not.toBeInTheDocument());
  expect(log().getAllByRole('listitem')).toHaveLength(1);
  expect(box()).toHaveValue('');
  expect(posts(server).map(({ body }) => body.text)).toEqual(['One\ntwo']);
});

test('on a phone Enter begins a line', async () => {
  window.matchMedia = () => ({ matches: false });
  const server = await openChat();
  await userEvent.type(box(), 'One{Enter}two');
  expect(posts(server)).toEqual([]);
  expect(box()).toHaveValue('One\ntwo');
});

test('quick messages go one after the other', async () => {
  const finish = [];
  const server = await openChat({
    'POST /api/chats/a1': () => new Promise((resolve) => finish.push(resolve)),
  });
  await userEvent.type(box(), 'One{Enter}Two{Enter}');
  expect(screen.getAllByText('Sending')).toHaveLength(2);
  expect(posts(server)).toHaveLength(1);
  await act(async () => finish[0](reply(201, { message: {} })));
  await waitFor(() => expect(posts(server)).toHaveLength(2));
});

test('one that failed can be sent again with the same id, also after leaving the page', async () => {
  const server = await openChat();
  const works = server.answers['POST /api/chats/a1'];
  server.answers['POST /api/chats/a1'] = offline;
  await userEvent.type(box(), 'Hi{Enter}');
  expect(await screen.findByText(/^Not sent\. Could not reach Auxi/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link', { name: 'Tasks' }));
  await userEvent.click(screen.getByRole('link', { name: 'Chat' }));
  server.answers['GET /api/chats'] = reply(200, { chats: [{ person: ann, lastMessage: message('1'), unreadCount: 0 }] });
  await fakeSocket.current.hear('changed', 'chats');
  await userEvent.click(await screen.findByRole('link', { name: /^Ann/ }));
  server.answers['POST /api/chats/a1'] = works;
  await userEvent.click(await screen.findByRole('button', { name: 'Send again' }));
  await waitFor(() => expect(screen.queryByText(/Not sent|Sending/)).not.toBeInTheDocument());
  expect(log().getAllByRole('listitem')).toHaveLength(1);
  const [first, second] = posts(server);
  expect(first.body.clientId).toMatch(/^[0-9a-f-]{36}$/);
  expect(second.body).toEqual(first.body);
});

test('one that failed can be removed', async () => {
  await openChat({ 'POST /api/chats/a1': failure(404, 'not_found', 'Gone') });
  await userEvent.type(box(), 'Hi{Enter}');
  await userEvent.click(await screen.findByRole('button', { name: 'Remove' }));
  expect(log().queryByRole('listitem')).not.toBeInTheDocument();
});

test('a new message arrives by itself and is marked as read', async () => {
  const { store, requests } = await openChat();
  store.messages = [message('1', { isRead: false })];
  await fakeSocket.current.hear('changed', 'chats');
  expect(await log().findByText('Text 1')).toBeInTheDocument();
  await waitFor(() =>
    expect(requests).toContainEqual({ method: 'PUT', path: '/api/chats/a1/read', body: { upTo: '1' } }),
  );
});

test('a page out of view does not mark anything as read until it is seen', async () => {
  const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  const { requests } = await openChat({ messages: [message('1', { isRead: false })] });
  const reads = () => requests.filter(({ method }) => method === 'PUT').length;
  expect(reads()).toBe(0);
  state.mockRestore();
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(reads()).toBe(1));
});

test('older messages come above', async () => {
  await openChat({
    'GET /api/chats/a1': reply(200, { person: ann, messages: [message('2')], hasMore: true }),
    'GET /api/chats/a1?before=2': reply(200, { person: ann, messages: [message('1')], hasMore: false }),
  });
  await userEvent.click(button('Show older messages'));
  await waitFor(() => expect(log().getAllByRole('listitem')).toHaveLength(2));
  expect(log().getAllByRole('listitem')[0]).toHaveTextContent('Text 1');
});

test('your own message can be deleted, after a question', async () => {
  const { answers, store } = await openChat({ messages: [message('1', { isOwn: true })] });
  answers['DELETE /api/chats/messages/1'] = () => {
    store.messages = [message('1', { isOwn: true, isDeleted: true, text: '' })];
    return reply(204);
  };
  await userEvent.click(button('Delete message'));
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete message' }));
  expect(await log().findByText('Message deleted')).toBeInTheDocument();
});

test('someone who cannot be reached says so', async () => {
  await openChat({ address: '/chat/x', 'GET /api/chats/x': failure(404, 'not_found', 'Not found') });
  expect(await screen.findByText("You can't chat with this person.")).toBeInTheDocument();
});

test('a change that comes while the first answer is on its way is not missed', async () => {
  let answer;
  const { answers } = await openChat({
    'GET /api/chats': () => new Promise((resolve) => (answer = resolve)),
  });
  const late = answer;
  answers['GET /api/chats'] = reply(200, {
    chats: [{ person: ann, lastMessage: message('1'), unreadCount: 1 }],
  });
  await fakeSocket.current.hear('changed', 'chats');
  await act(async () => late(reply(200, { chats: [] })));
  expect(await screen.findByRole('link', { name: 'Chat 1 unread' })).toBeInTheDocument();
});

test('the connection loads the chats again when it is back, and closes with the login', async () => {
  const { answers } = await openChat();
  const socket = fakeSocket.current;
  answers['GET /api/chats/a1'] = reply(200, { person: ann, messages: [message('9')], hasMore: false });
  await socket.hear('connect');
  expect(await log().findByText('Text 9')).toBeInTheDocument();

  answers['GET /api/account'] = notLoggedIn;
  await socket.hear('disconnect', 'io server disconnect');
  await waitFor(() => expect(socket.disconnect).toHaveBeenCalled());
  expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
});

test('one whose answer got lost is not called unsent once it is there', async () => {
  const { store, queryClient } = await openChat({ 'POST /api/chats/a1': offline });
  await userEvent.type(box(), 'Hi{Enter}');
  await screen.findByText(/^Not sent/);
  const [{ clientId }] = queryClient.getQueryData(['outbox', '1', 'a1']);
  store.messages = [message('1', { text: 'Hi', isOwn: true, clientId })];
  await fakeSocket.current.hear('changed', 'chats');
  await waitFor(() => expect(screen.queryByText(/^Not sent/)).not.toBeInTheDocument());
  await waitFor(() => expect(queryClient.getQueryData(['outbox', '1', 'a1'])).toEqual([]));
});

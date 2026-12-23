import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { io } from 'socket.io-client';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { Chat, Message } from '../src/features/chat/chat.models.js';
import { registeredAgent, startTestApp } from './helpers.js';

const missingId = '0123456789abcdef01234567';
let server;
let ann;
let bob;
let cat;
beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  [ann, bob, cat] = await Promise.all(
    ['Ann', 'Bob', 'Cat'].map((displayName) => registeredAgent(server.app, { displayName })),
  );
});
afterEach(() => vi.restoreAllMocks());

const at = ({ account }) => `/api/chats/${account.id}`;
const send = (from, to, text = 'Hi', clientId = randomUUID()) =>
  from.agent.post(at(to)).send({ text, clientId });
const sent = async (...args) => (await send(...args).expect(201)).body.message;
const chats = async ({ agent }) => (await agent.get('/api/chats').expect(200)).body.chats;
const open = async ({ agent }, other, query = '') =>
  (await agent.get(at(other) + query).expect(200)).body;
const read = ({ agent }, other, upTo) => agent.put(`${at(other)}/read`).send({ upTo });
const block = ({ agent }, { account }) => agent.put(`/api/people/${account.id}/block`).expect(204);

test('every route needs a login', async () => {
  const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
  for (const [method, address] of [
    ['get', ''],
    ['get', `/${missingId}`],
    ['post', `/${missingId}`],
    ['put', `/${missingId}/read`],
    ['delete', `/messages/${missingId}`],
  ]) {
    expect((await visitor[method](`/api/chats${address}`)).status, address).toBe(401);
  }
});

describe('messages', () => {
  test('reach the other, newest first, and make one chat for both', async () => {
    await sent(ann, bob, 'One\r\ntwo ');
    await sent(bob, ann, 'Three');
    const { person, messages, hasMore } = await open(bob, ann);
    expect(person).toMatchObject({ name: 'Ann', isOnline: false });
    expect(hasMore).toBe(false);
    expect(messages.map(({ text, isOwn }) => [text, isOwn])).toEqual([
      ['Three', true],
      ['One\ntwo', false],
    ]);
    expect(messages[1].clientId).toBeUndefined();
    expect(await Chat.countDocuments()).toBe(1);
    expect(JSON.stringify(await chats(bob))).not.toContain('@');
  });

  test('sent again after a lost answer are there once', async () => {
    const clientId = randomUUID();
    const [first, second] = await Promise.all([
      sent(ann, bob, 'Hi', clientId),
      sent(ann, bob, 'Hi', clientId),
    ]);
    expect(first.id).toBe(second.id);
    expect((await open(bob, ann)).messages).toHaveLength(1);
    await send(ann, cat, 'Hi', clientId).expect(404);
  });

  test('two first ones at the same moment make one chat', async () => {
    await Promise.all([sent(ann, bob), sent(bob, ann), sent(ann, bob)]);
    expect(await Chat.countDocuments()).toBe(1);
    const [chat] = await chats(ann);
    expect(chat.lastMessage.id).toBe((await open(ann, bob)).messages[0].id);
  });

  test('come 30 at a time', async () => {
    const [from, to] = [ann.account.id, bob.account.id];
    const pair = [from, to].sort().join(':');
    await Message.insertMany(
      Array.from({ length: 35 }, (_, i) => ({ pair, from, to, text: `M${i}`, clientId: `${i}` })),
    );
    const first = await open(bob, ann);
    expect(first.messages).toHaveLength(30);
    expect(first.hasMore).toBe(true);
    const second = await open(bob, ann, `?before=${first.messages.at(-1).id}`);
    expect(second.messages.map(({ text }) => text)).toEqual(['M4', 'M3', 'M2', 'M1', 'M0']);
    expect(second.hasMore).toBe(false);
  });

  test.each([
    [{ text: ' ' }],
    [{ text: 'a'.repeat(2001) }],
    [{ text: 5 }],
    [{ clientId: 'x' }],
    [{ clientId: undefined }],
  ])('refuses %j', async (changes) => {
    await ann.agent.post(at(bob)).send({ text: 'Hi', clientId: randomUUID(), ...changes }).expect(400);
  });

  test('cannot go to yourself, to nobody, or into another space', async () => {
    await send(ann, ann).expect(400);
    await ann.agent.post(`/api/chats/${missingId}`).send({ text: 'Hi', clientId: randomUUID() }).expect(404);
    await User.updateOne({ _id: bob.account.id }, { space: 'demo-1' });
    await send(ann, bob).expect(404);
    await ann.agent.get(at(bob)).expect(404);
  });

  test('are deleted by the sender only, for both, and their text is gone', async () => {
    const message = await sent(ann, bob, 'Secret');
    await bob.agent.delete(`/api/chats/messages/${message.id}`).expect(404);
    await ann.agent.delete(`/api/chats/messages/${message.id}`).expect(204);
    expect((await open(bob, ann)).messages).toMatchObject([{ text: '', isDeleted: true }]);
    expect((await chats(bob))[0]).toMatchObject({ unreadCount: 0, lastMessage: { isDeleted: true } });
    expect(JSON.stringify(await Message.find())).not.toContain('Secret');
  });
});

test('the list has the newest chat first and counts what is unread', async () => {
  await sent(ann, bob);
  const second = await sent(ann, bob);
  await sent(cat, bob, 'From Cat');
  const summary = async (who) =>
    (await chats(who)).map(({ person, unreadCount }) => [person.name, unreadCount]);
  expect(await summary(bob)).toEqual([
    ['Cat', 1],
    ['Ann', 2],
  ]);
  expect(await summary(ann)).toEqual([['Bob', 0]]);

  const third = await sent(ann, bob);
  await read(bob, ann, second.id).expect(204);
  expect(await summary(bob)).toEqual([
    ['Ann', 1],
    ['Cat', 1],
  ]);
  await read(bob, ann, third.id).expect(204);
  expect((await summary(bob))[0]).toEqual(['Ann', 0]);
  await read(bob, ann, 'nope').expect(400);
});

describe('blocking', () => {
  test('hides the chat from both and stops new messages, until it ends', async () => {
    await sent(ann, bob);
    await block(bob, ann);
    expect(await chats(ann)).toEqual([]);
    expect(await chats(bob)).toEqual([]);
    await send(ann, bob).expect(404);
    await ann.agent.get(at(bob)).expect(404);
    await bob.agent.delete(`/api/people/${ann.account.id}/block`).expect(204);
    expect(await chats(ann)).toHaveLength(1);
  });

  test('while a message is being sent leaves none behind', async () => {
    const create = Message.create.bind(Message);
    vi.spyOn(Message, 'create').mockImplementationOnce(async (value) => {
      await block(bob, ann);
      return create(value);
    });
    await send(ann, bob).expect(404);
    expect(await Message.countDocuments()).toBe(0);
  });
});

test('the chats go with the account, for both', async () => {
  await sent(ann, bob);
  await sent(bob, ann);
  await sent(bob, cat);
  await ann.agent.delete('/api/account').send({ displayName: 'Ann', password: ann.password }).expect(204);
  expect((await chats(bob)).map(({ person }) => person.name)).toEqual(['Cat']);
  expect(await Message.countDocuments()).toBe(1);
});

describe('live', () => {
  let http;
  let address;
  const sockets = [];
  beforeAll(async () => {
    http = createServer(server.app);
    server.app.locals.live.attach(http);
    await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
    address = `http://127.0.0.1:${http.address().port}`;
  });
  afterEach(() => sockets.splice(0).forEach((socket) => socket.disconnect()));
  afterAll(async () => {
    server.app.locals.live.stop();
    await new Promise((resolve) => http.close(resolve));
  });

  // Opens a page's connection with the login of `who`, and collects what it is told.
  async function connect(who, { origin = server.config.appOrigin, ...options } = {}) {
    const cookies = who.agent.jar.getCookies({ path: '/api', secure: false, script: false, domain: '127.0.0.1' });
    const socket = io(address, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: { Origin: origin, Cookie: cookies.toValueString() },
      ...options,
    });
    sockets.push(socket);
    socket.told = [];
    socket.on('changed', (kind) => socket.told.push(kind));
    socket.gone = new Promise((resolve) => socket.on('disconnect', resolve));
    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    return socket;
  }
  const told = (socket) => vi.waitFor(() => expect(socket.told).toContain('chats'));

  test('a message tells both people and nobody else, without its text', async () => {
    const [a, b, c] = [await connect(ann), await connect(bob), await connect(cat)];
    await sent(ann, bob);
    await Promise.all([told(a), told(b)]);
    await sleep(50);
    expect(b.told).toEqual(['chats']);
    expect(c.told).toEqual([]);
  });

  test('who is online is known, and told to those who chat with them', async () => {
    await sent(ann, bob);
    const a = await connect(ann);
    expect((await chats(ann))[0].person.isOnline).toBe(false);
    a.told = [];
    await connect(bob);
    await told(a);
    expect((await chats(ann))[0].person.isOnline).toBe(true);
    expect((await open(ann, bob)).person.isOnline).toBe(true);
  });

  test('needs a login, and a page of Auxi itself', async () => {
    const visitor = { agent: request.agent(server.app) };
    await expect(connect(visitor)).rejects.toThrow('not_logged_in');
    await expect(connect(ann, { origin: 'https://evil.example' })).rejects.toThrow();
  });

  test('ends with the login', async () => {
    const socket = await connect(ann);
    const other = await connect(bob);
    await ann.agent.post('/api/account/logout').expect(204);
    await socket.gone;
    expect(other.connected).toBe(true);

    const passwords = { currentPassword: bob.password, newPassword: 'other-password' };
    await bob.agent.put('/api/account/password').send(passwords).expect(204);
    await other.gone;
  });
});

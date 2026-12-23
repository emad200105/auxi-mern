import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import * as data from '../src/features/demo/demo.data.js';
import { removeEndedDemos } from '../src/features/demo/demo.service.js';
import { registeredAgent, startTestApp } from './helpers.js';

const day = 24 * 60 * 60 * 1000;
let server;
beforeAll(async () => {
  server = await startTestApp({ config: { demoAnswerMs: 5 } });
});
afterAll(() => server.close());
beforeEach(() => server.clear());
afterEach(() => vi.useRealTimers());

async function openDemo() {
  const agent = request.agent(server.app).set('Origin', server.config.appOrigin);
  const res = await agent.post('/api/demo').send({ timeZone: 'Asia/Dhaka' }).expect(201);
  const get = async (address) => (await agent.get(`/api${address}`).expect(200)).body;
  return { agent, get, account: res.body.account };
}

// How many documents there are in each collection, leaving out the empty ones.
async function counts() {
  const all = {};
  for (const collection of await mongoose.connection.db.collections()) {
    const count = await collection.countDocuments();
    if (count > 0) all[collection.collectionName] = count;
  }
  return all;
}

test('a demo opens filled, in the time zone of the visitor', async () => {
  const { get, account } = await openDemo();
  expect(account).toMatchObject({
    email: null,
    hasPassword: false,
    timeZone: 'Asia/Dhaka',
    points: data.visitorPoints,
  });
  expect(new Date(account.demoEndsAt) - Date.now()).toBeGreaterThan(day - 10_000);
  expect((await get('/decks')).decks.map(({ name }) => name)).toEqual(data.decks.map(({ name }) => name));
  expect((await get('/reviews')).dueCount).toBeGreaterThan(3);
  expect((await get('/tasks')).tasks).toHaveLength(data.tasks.length);
  expect((await get('/notes')).count).toBe(data.notes.length);
  expect((await get('/events/next')).events[0].title).toBe('Study group');
  expect((await get('/posts')).posts).toHaveLength(data.posts.length);
  const { chats } = await get('/chats');
  expect(chats[0]).toMatchObject({ unreadCount: 1, person: { name: 'Nadia Rahman', isDemoContact: true } });
  expect((await get('/people/ranking?of=following')).people).toHaveLength(3);
  const { notes } = await get(`/people/${chats[0].person.id}/notes`);
  expect(notes).toHaveLength(1);
});

test('demos and real people never see each other', async () => {
  const real = await registeredAgent(server.app, { displayName: 'Nadia Real' });
  await real.agent.post('/api/posts').field('text', 'Real').expect(201);
  const [one, two] = [await openDemo(), await openDemo()];
  for (const { get } of [one, two]) {
    const names = (await get('/people/ranking?of=everyone')).people.map(({ person }) => person.name);
    expect(names).toHaveLength(data.contacts.length + 1);
    expect(names).not.toContain('Nadia Real');
    expect((await get('/people?search=nadia')).people).toHaveLength(1);
    expect(JSON.stringify(await get('/posts'))).not.toContain('Real');
  }
  await one.agent.get(`/api/people/${two.account.id}`).expect(404);
  await one.agent.get(`/api/people/${real.account.id}`).expect(404);
  const { body } = await real.agent.get('/api/people?search=nadia');
  expect(body.people).toEqual([]);
});

test('a contact answers by itself, a real person does not', async () => {
  const { agent, get } = await openDemo();
  const { person } = (await get('/chats')).chats[1];
  const address = `/chats/${person.id}`;
  await agent.post(`/api${address}`).send({ text: 'Hi', clientId: randomUUID() }).expect(201);
  await vi.waitFor(async () => {
    const { messages } = await get(address);
    expect(messages.map(({ isOwn }) => isOwn).slice(0, 2)).toEqual([false, true]);
  });
});

test('no own pictures, no password, but the sample pictures', async () => {
  const { agent } = await openDemo();
  const file = Buffer.from('x');
  await agent.put('/api/account/picture').attach('picture', file, 'a.png').expect(403);
  await agent.post('/api/posts').field('text', 'Hi').attach('picture', file, 'a.png').expect(403);
  await agent.post('/api/posts').field('text', 'Hi').expect(201);
  const passwords = { currentPassword: 'password123', newPassword: 'password456' };
  await agent.put('/api/account/password').send(passwords).expect(400);
  const res = await agent.put('/api/demo/picture').send({ name: 'mug' }).expect(200);
  expect(res.body.account.pictureUrl).toBe('/demo/mug.svg');
  await agent.put('/api/demo/picture').send({ name: '../x' }).expect(400);
});

test('leaving removes the whole demo and nothing else', async () => {
  const real = await registeredAgent(server.app);
  await real.agent.post('/api/notes').send({ title: 'Mine', text: '' }).expect(201);
  const before = await counts();
  const { agent } = await openDemo();
  await agent.delete('/api/demo').expect(204);
  await agent.get('/api/account').expect(401);
  expect(await counts()).toEqual(before);
  await real.agent.delete('/api/demo').expect(403);
});

test('after a day it is over, and is removed', async () => {
  const first = await openDemo();
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + day - 60_000 });
  const second = await openDemo();
  await first.agent.get('/api/account').expect(200);
  vi.setSystemTime(Date.now() + 120_000);
  await first.agent.get('/api/account').expect(401);
  await removeEndedDemos(server.app.locals);
  expect(await User.distinct('space')).toHaveLength(1);
  await second.agent.get('/api/account').expect(200);
});

test('there can only be so many at once', async () => {
  await User.insertMany(
    Array.from({ length: 200 }, (_, i) => ({
      displayName: 'D',
      displayNameKey: 'd',
      space: `demo-${i}`,
      demoEndsAt: new Date(Date.now() + day),
    })),
  );
  const agent = request.agent(server.app).set('Origin', server.config.appOrigin);
  expect((await agent.post('/api/demo').send({}).expect(503)).body.error.code).toBe('demo_full');
});

import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { CalendarEvent } from '../src/features/events/event.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let ann;
let bob;
beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  [ann, bob] = await Promise.all([registeredAgent(server.app), registeredAgent(server.app)]);
});

const exam = { title: 'Exam', day: '2027-01-05', time: '09:30', notes: 'Room 4' };
const add = async (changes, { agent } = ann) =>
  (await agent.post('/api/events').send({ ...exam, ...changes }).expect(201)).body.event;
const between = async (from, to, { agent } = ann) =>
  (await agent.get(`/api/events?from=${from}&to=${to}`).expect(200)).body.events;
const picture = (width = 2000) =>
  sharp({ create: { width, height: 1000, channels: 3, background: '#ff7a59' } }).png().toBuffer();
const files = async () => (await readdir(server.config.uploadDir).catch(() => [])).length;

test('needs a login, and never touches the events of someone else', async () => {
  const event = await add();
  const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
  for (const [method, address, body] of [
    ['get', '/api/events?from=2027-01-01&to=2027-01-31'],
    ['post', '/api/events', exam],
    ['patch', `/api/events/${event.id}`, exam],
    ['put', `/api/events/${event.id}/picture`],
    ['delete', `/api/events/${event.id}/picture`],
    ['delete', `/api/events/${event.id}`],
  ]) {
    expect((await visitor[method](address).send(body)).status).toBe(401);
  }
  await bob.agent.patch(`/api/events/${event.id}`).send(exam).expect(404);
  await bob.agent.delete(`/api/events/${event.id}`).expect(404);
  await bob.agent.delete(`/api/events/${event.id}/picture`).expect(404);
  await bob.agent.put(`/api/events/${event.id}/picture`).attach('picture', await picture(), 'a.png').expect(404);
  expect(await files()).toBe(0);
  expect(await between('2027-01-01', '2027-01-31', bob)).toEqual([]);
  expect(await between('2027-01-01', '2027-01-31')).toEqual([event]);
});

test('are given for a range of days, by day and time, whole days first', async () => {
  await add({ title: 'Late', time: '18:00' });
  await add({ title: 'Whole day', time: null });
  await add({ title: 'Early', time: '08:00' });
  await add({ title: 'Edge', day: '2027-01-31' });
  await add({ title: 'Outside', day: '2027-02-01' });
  expect((await between('2027-01-01', '2027-01-31')).map(({ title }) => title)).toEqual([
    'Whole day',
    'Early',
    'Late',
    'Edge',
  ]);
});

test('the next ones start today, in the time zone of the person, and are at most ten', async () => {
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  await add({ title: 'Past', day: day(-2) });
  await Promise.all(Array.from({ length: 12 }, (_, i) => add({ title: `N${i}`, day: day(i + 1) })));
  const { events } = (await ann.agent.get('/api/events/next').expect(200)).body;
  expect(events.map(({ title }) => title)).toEqual(Array.from({ length: 10 }, (_, i) => `N${i}`));
});

test('time, notes and picture may be left out, and all can be changed', async () => {
  const res = await ann.agent.post('/api/events').send({ title: 'Holiday', day: '2027-01-05' });
  expect(res.body.event).toMatchObject({ time: null, notes: '', pictureUrl: null });
  const changed = await ann.agent.patch(`/api/events/${res.body.event.id}`).send(exam).expect(200);
  expect(changed.body.event).toMatchObject(exam);
});

test.each([
  ['title', ''],
  ['day', '2027-13-01'],
  ['day', null],
  ['time', '25:00'],
  ['time', '9:30'],
  ['notes', 'a'.repeat(1001)],
])('refuses a bad %s: %j', async (field, value) => {
  const res = await ann.agent.post('/api/events').send({ ...exam, [field]: value });
  expect(res.status).toBe(400);
  expect(res.body.error.fields[field]).toBeTruthy();
});

test.each(['', '?from=2027-01-01', '?from=x&to=y', '?from=2027-01-01&to=2028-12-31'])(
  'refuses the range %j',
  async (query) => {
    await ann.agent.get(`/api/events${query}`).expect(400);
  },
);

test('a picture is made at most 1600 pixels, replaced, removed, and goes with the event', async () => {
  const event = await add();
  const put = async () =>
    (await ann.agent.put(`/api/events/${event.id}/picture`).attach('picture', await picture(), 'a.png').expect(200))
      .body.event.pictureUrl;
  const url = await put();
  const saved = await sharp((await ann.agent.get(url).expect(200)).body).metadata();
  expect(saved).toMatchObject({ width: 1600, format: 'webp' });

  expect(await put()).not.toBe(url);
  expect(await files()).toBe(1);
  await ann.agent.delete(`/api/events/${event.id}/picture`).expect(200);
  expect(await files()).toBe(0);
  await put();
  await ann.agent.delete(`/api/events/${event.id}`).expect(204);
  expect(await files()).toBe(0);
});

test('go with the account, pictures included', async () => {
  const event = await add();
  await add({}, bob);
  await ann.agent.put(`/api/events/${event.id}/picture`).attach('picture', await picture(), 'a.png').expect(200);
  const { displayName } = ann.account;
  await ann.agent.delete('/api/account').send({ displayName, password: ann.password }).expect(204);
  expect(await CalendarEvent.countDocuments()).toBe(1);
  expect(await files()).toBe(0);
});

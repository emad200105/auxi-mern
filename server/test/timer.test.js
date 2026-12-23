import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { FocusTimer } from '../src/features/timer/timer.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

const minute = 60_000;
let server;
let ann;
beforeAll(async () => {
  server = await startTestApp();
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T10:00:00Z') });
  ann = await registeredAgent(server.app);
});
afterEach(() => vi.useRealTimers());

const wait = (minutes) => vi.setSystemTime(Date.now() + minutes * minute);
const look = async () => (await ann.agent.get('/api/timer').expect(200)).body;
const press = (what) => ann.agent.post(`/api/timer${what}`);
const start = (minutes = 25) => press('').send({ minutes });
const points = async () => (await ann.agent.get('/api/account').expect(200)).body.account.points;

test('needs a login', async () => {
  await request(server.app).get('/api/timer').expect(401);
});

test('counts down on the server, so it survives leaving the page', async () => {
  expect(await look()).toEqual({ timer: null });
  const res = await start().expect(201);
  expect(res.body.timer).toEqual({ minutes: 25, isRunning: true, remainingMs: 25 * minute });
  wait(10);
  expect((await look()).timer.remainingMs).toBe(15 * minute);
});

test('a pause stops the time, and only unpaused time counts', async () => {
  await start(5);
  wait(2);
  expect((await press('/pause').expect(200)).body.timer).toMatchObject({ isRunning: false, remainingMs: 3 * minute });
  wait(60);
  expect((await look()).timer).toMatchObject({ isRunning: false, remainingMs: 3 * minute });
  await press('/resume').expect(200);
  wait(2);
  expect((await look()).timer.remainingMs).toBe(minute);
  expect(await points()).toBe(0);
  wait(1);
  expect(await look()).toMatchObject({ timer: null, finished: { minutes: 5 }, earned: { points: 5, total: 5 } });
});

test.each([5, 10, 25])('%i minutes earn as many points, once', async (minutes) => {
  await start(minutes);
  wait(minutes);
  await Promise.all([look(), look(), look()]);
  expect(await look()).toEqual({ timer: null });
  expect(await points()).toBe(minutes);
});

test('there is no daily limit', async () => {
  for (let i = 0; i < 4; i++) {
    await start(25).expect(201);
    wait(25);
  }
  await look();
  expect(await points()).toBe(100);
});

test('one that ended while the app was closed counts on the next visit', async () => {
  await start(25);
  wait(3 * 24 * 60);
  expect((await look()).finished).toEqual({ minutes: 25 });
  expect(await points()).toBe(25);
});

test('a paused one is dropped after a day', async () => {
  await start(25);
  await press('/pause');
  wait(24 * 60 + 1);
  expect(await look()).toEqual({ timer: null });
  expect(await points()).toBe(0);
});

test('reset ends it without points', async () => {
  await start(5);
  wait(4);
  expect((await ann.agent.delete('/api/timer').expect(200)).body).toEqual({ timer: null });
  wait(5);
  await look();
  expect(await points()).toBe(0);
});

test('reset just after the end still counts', async () => {
  await start(5);
  wait(5);
  expect((await ann.agent.delete('/api/timer')).body).toMatchObject({ finished: { minutes: 5 } });
  expect(await points()).toBe(5);
});

test('only one runs at a time', async () => {
  const results = await Promise.all([start(5), start(10), start(25)]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  expect(await FocusTimer.countDocuments()).toBe(1);
});

test('pressing the same button twice changes nothing more', async () => {
  await press('/pause').expect(200);
  await start(5);
  await press('/resume').expect(200);
  wait(1);
  await press('/pause');
  wait(1);
  expect((await press('/pause')).body.timer.remainingMs).toBe(4 * minute);
});

test.each([1, 26, '25', null])('refuses %j minutes', async (minutes) => {
  await start(minutes).expect(400);
});

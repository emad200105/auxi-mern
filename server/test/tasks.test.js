import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { Task } from '../src/features/tasks/task.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

const missingId = '0123456789abcdef01234567';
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

const essay = { title: 'Essay', dueDay: '2027-01-05', urgent: true, important: true };
const add = async (changes, { agent } = ann) =>
  (await agent.post('/api/tasks').send({ ...essay, ...changes }).expect(201)).body.task;
const change = async (task, changes) =>
  (await ann.agent.patch(`/api/tasks/${task.id}`).send(changes).expect(200)).body.task;
const list = async ({ agent } = ann) => (await agent.get('/api/tasks').expect(200)).body.tasks;

test('needs a login, and never touches the tasks of someone else', async () => {
  const task = await add();
  const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
  for (const [method, address, body] of [
    ['get', '/api/tasks'],
    ['post', '/api/tasks', essay],
    ['patch', `/api/tasks/${task.id}`, { title: 'X' }],
    ['delete', `/api/tasks/${task.id}`],
  ]) {
    expect((await visitor[method](address).send(body)).status).toBe(401);
    if (address.includes(task.id)) {
      expect((await bob.agent[method](address).send(body)).status).toBe(404);
    }
  }
  await ann.agent.patch(`/api/tasks/${missingId}`).send({ title: 'X' }).expect(404);
  expect(await list(bob)).toEqual([]);
  expect(await list()).toEqual([task]);
});

test('can be added, moved to another group and given another day', async () => {
  const task = await add();
  expect(task).toMatchObject({ ...essay, done: false });

  expect(await change(task, { urgent: false })).toMatchObject({ urgent: false, important: true });
  expect(await change(task, { dueDay: null })).toMatchObject({ dueDay: null, title: 'Essay' });
});

test('open ones come by day, those without a day last', async () => {
  await add({ title: 'No day', dueDay: null });
  await add({ title: 'Later', dueDay: '2027-02-01' });
  await add({ title: 'Soon', dueDay: '2027-01-01' });
  expect((await list()).map(({ title }) => title)).toEqual(['Soon', 'Later', 'No day']);
});

test('finished ones come last, the latest first, and can be opened again', async () => {
  const [first, second, open] = [await add({ title: '1' }), await add({ title: '2' }), await add({ title: '3' })];
  await change(first, { done: true });
  await change(second, { done: true });
  expect((await list()).map(({ title }) => title)).toEqual(['3', '2', '1']);
  expect(await change(second, { done: false })).toMatchObject({ done: false });
  expect((await list()).filter(({ done }) => !done).map(({ id }) => id).sort()).toEqual(
    [second.id, open.id].sort(),
  );
});

test('only the last 50 finished ones are listed', async () => {
  const task = { owner: ann.account.id, title: 'T', doneAt: new Date() };
  await Task.insertMany(Array.from({ length: 60 }, () => task));
  expect(await list()).toHaveLength(50);
});

test.each([
  ['title', '  '],
  ['title', 'a'.repeat(201)],
  ['dueDay', '2027-02-30'],
  ['dueDay', '5 Jan'],
  ['urgent', 'yes'],
])('refuses a bad %s: %j', async (field, value) => {
  const res = await ann.agent.post('/api/tasks').send({ ...essay, [field]: value });
  expect(res.status).toBe(400);
  expect(res.body.error.fields[field]).toBeTruthy();
});

test('stops at 1,000 open tasks', async () => {
  await Task.insertMany(Array.from({ length: 1000 }, () => ({ owner: ann.account.id, title: 'T' })));
  const res = await ann.agent.post('/api/tasks').send(essay);
  expect(res.body.error.code).toBe('too_many_tasks');
});

test('can be deleted, and go with the account', async () => {
  const task = await add();
  await add();
  await add({}, bob);
  await ann.agent.delete(`/api/tasks/${task.id}`).expect(204);
  expect(await list()).toHaveLength(1);
  const { displayName } = ann.account;
  await ann.agent.delete('/api/account').send({ displayName, password: ann.password }).expect(204);
  expect(await Task.countDocuments()).toBe(1);
});

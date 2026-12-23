import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { Block, Follow } from '../src/features/people/people.models.js';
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

const idOf = ({ account }) => account.id;
const profile = async (who, of) => (await who.agent.get(`/api/people/${idOf(of)}`).expect(200)).body.person;
const follow = (who, whom) => who.agent.put(`/api/people/${idOf(whom)}/follow`);
const block = (who, whom) => who.agent.put(`/api/people/${idOf(whom)}/block`);
const find = async ({ agent }, search) =>
  (await agent.get(`/api/people?search=${search}`).expect(200)).body.people.map(({ name }) => name);
const ranking = async ({ agent }, of) => (await agent.get(`/api/people/ranking?of=${of}`).expect(200)).body;
const setPoints = (who, points) => User.updateOne({ _id: idOf(who) }, { points });

test('every route needs a login', async () => {
  const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
  for (const [method, address] of [
    ['get', ''],
    ['get', '/ranking?of=everyone'],
    ['get', '/blocked'],
    ['get', `/${missingId}`],
    ['get', `/${missingId}/notes`],
    ['get', `/${missingId}/notes/${missingId}`],
    ['put', `/${missingId}/follow`],
    ['delete', `/${missingId}/follow`],
    ['put', `/${missingId}/block`],
    ['delete', `/${missingId}/block`],
  ]) {
    expect((await visitor[method](`/api/people${address}`)).status, address).toBe(401);
  }
});

test('a profile shows what others may know, and never the email', async () => {
  await follow(ann, bob).expect(204);
  await follow(cat, bob).expect(204);
  await follow(bob, ann).expect(204);
  const res = await ann.agent.get(`/api/people/${idOf(bob)}`).expect(200);
  expect(res.body.person).toEqual({
    id: idOf(bob),
    name: 'Bob',
    pictureUrl: null,
    points: 0,
    isDemoContact: false,
    followerCount: 2,
    followingCount: 1,
    isFollowing: true,
    isSelf: false,
  });
  expect(JSON.stringify(res.body)).not.toContain('@');
  expect(await profile(ann, ann)).toMatchObject({ isSelf: true });
});

test('people are found by a part of their name, never yourself or anyone in another space', async () => {
  const other = await registeredAgent(server.app, { displayName: 'Bobby' });
  await User.updateOne({ _id: idOf(other) }, { space: 'demo-1' });
  expect(await find(ann, 'BO')).toEqual(['Bob']);
  expect(await find(ann, 'ann')).toEqual([]);
  expect(await find(ann, '')).toEqual([]);
  expect(await find(ann, '.')).toEqual([]);
  await ann.agent.get(`/api/people/${idOf(other)}`).expect(404);
  await follow(ann, other).expect(404);
  await block(ann, other).expect(404);
  expect((await ranking(ann, 'everyone')).people).toHaveLength(3);
});

describe('following', () => {
  test('twice counts once, and can be undone', async () => {
    await Promise.all([follow(ann, bob), follow(ann, bob)]);
    expect(await profile(ann, bob)).toMatchObject({ followerCount: 1, isFollowing: true });
    await ann.agent.delete(`/api/people/${idOf(bob)}/follow`).expect(204);
    await ann.agent.delete(`/api/people/${idOf(bob)}/follow`).expect(204);
    expect(await profile(ann, bob)).toMatchObject({ followerCount: 0, isFollowing: false });
  });

  test('yourself or nobody is not possible', async () => {
    await follow(ann, ann).expect(400);
    await ann.agent.put(`/api/people/${missingId}/follow`).expect(404);
    await ann.agent.put('/api/people/nope/follow').expect(404);
  });
});

describe('shared notes', () => {
  let shared;
  let hidden;
  beforeEach(async () => {
    const add = async (body) => (await bob.agent.post('/api/notes').send(body)).body.note;
    shared = await add({ title: 'Shared', text: 'For all', shared: true });
    hidden = await add({ title: 'Private', text: 'For me' });
  });
  const notes = (who) => who.agent.get(`/api/people/${idOf(bob)}/notes`);
  const note = (who, { id }) => who.agent.get(`/api/people/${idOf(bob)}/notes/${id}`);

  test('are only for followers, and only the shared ones', async () => {
    await notes(ann).expect(403);
    await note(ann, shared).expect(403);
    await follow(ann, bob);
    expect((await notes(ann).expect(200)).body).toMatchObject({
      count: 1,
      notes: [{ title: 'Shared', excerpt: 'For all' }],
    });
    expect((await note(ann, shared).expect(200)).body.note).toMatchObject({ text: 'For all' });
    await note(ann, hidden).expect(404);
    await notes(bob).expect(200);
  });

  test.each([
    ['unsharing', () => bob.agent.patch(`/api/notes/${shared.id}`).send({ shared: false }), 404],
    ['unfollowing', () => ann.agent.delete(`/api/people/${idOf(bob)}/follow`), 403],
    ['blocking', () => block(bob, ann), 404],
  ])('%s ends that at once', async (_, act, status) => {
    await follow(ann, bob);
    await act();
    await note(ann, shared).expect(status);
  });

  test("a note of someone else cannot be read through a person who is followed", async () => {
    const own = (await cat.agent.post('/api/notes').send({ title: 'Cat', text: '', shared: true })).body.note;
    await follow(ann, bob);
    await note(ann, own).expect(404);
  });
});

describe('blocking', () => {
  test('hides both from each other and ends following', async () => {
    await follow(ann, bob);
    await follow(bob, ann);
    await block(ann, bob).expect(204);

    for (const [who, whom, name] of [
      [ann, bob, 'Bob'],
      [bob, ann, 'Ann'],
    ]) {
      await who.agent.get(`/api/people/${idOf(whom)}`).expect(404);
      await follow(who, whom).expect(404);
      expect(await find(who, name)).toEqual([]);
      expect((await ranking(who, 'everyone')).people.map(({ person }) => person.name)).not.toContain(name);
    }
    expect(await Follow.countDocuments()).toBe(0);
    expect(await find(cat, 'Bob')).toEqual(['Bob']);
  });

  test('only the one who blocked sees it and can end it', async () => {
    await block(ann, bob);
    await block(ann, bob).expect(204);
    const blocked = async ({ agent }) => (await agent.get('/api/people/blocked')).body.people;
    expect((await blocked(ann)).map(({ name }) => name)).toEqual(['Bob']);
    expect(await blocked(bob)).toEqual([]);
    await bob.agent.delete(`/api/people/${idOf(ann)}/block`).expect(204);
    await profile(ann, cat);
    await ann.agent.get(`/api/people/${idOf(bob)}`).expect(404);

    await ann.agent.delete(`/api/people/${idOf(bob)}/block`).expect(204);
    expect(await profile(ann, bob)).toMatchObject({ isFollowing: false });
  });

  test('yourself is not possible', () => block(ann, ann).expect(400));

  test('at the same moment as being followed leaves no follow behind', async () => {
    const create = Follow.updateOne.bind(Follow);
    vi.spyOn(Follow, 'updateOne').mockImplementationOnce(async (...args) => {
      await block(bob, ann);
      return create(...args);
    });
    await follow(ann, bob).expect(404);
    expect(await Follow.countDocuments()).toBe(0);
  });
});

describe('the ranking', () => {
  test('of everyone and of those you follow includes yourself; equal points share a rank', async () => {
    await setPoints(ann, 10);
    await setPoints(bob, 30);
    await setPoints(cat, 10);
    const names = ({ people }) => people.map(({ rank, person, isSelf }) => [rank, person.name, isSelf]);
    const all = await ranking(ann, 'everyone');
    expect(names(all)).toEqual([
      [1, 'Bob', false],
      [2, 'Ann', true],
      [2, 'Cat', false],
    ]);
    expect(all.own).toEqual({ rank: 2, points: 10 });
    expect(names(await ranking(ann, 'following'))).toEqual([[1, 'Ann', true]]);
    await follow(ann, bob);
    expect(names(await ranking(ann, 'following'))).toHaveLength(2);
    await ann.agent.get('/api/people/ranking?of=x').expect(400);
  });

  test('shows the first 100 and still tells your own place', async () => {
    await User.insertMany(
      Array.from({ length: 120 }, (_, i) => ({ displayName: `P${i}`, displayNameKey: `p${i}`, points: 5 })),
    );
    const { people, own } = await ranking(ann, 'everyone');
    expect(people).toHaveLength(100);
    expect(own).toEqual({ rank: 121, points: 0 });
  });
});

test('something that cannot be an id is not found', async () => {
  for (const what of ['follow', 'block']) {
    await ann.agent.put(`/api/people/nope/${what}`).expect(404);
    await ann.agent.delete(`/api/people/nope/${what}`).expect(404);
  }
  const upTo = missingId;
  await ann.agent.put('/api/chats/nope/read').send({ upTo }).expect(404);
});

test('follows and blocks go with the account, on both sides', async () => {
  await follow(ann, bob);
  await follow(cat, ann);
  await block(bob, cat);
  await ann.agent.delete('/api/account').send({ displayName: 'Ann', password: ann.password }).expect(204);
  expect(await Follow.countDocuments()).toBe(0);
  await cat.agent.delete('/api/account').send({ displayName: 'Cat', password: cat.password }).expect(204);
  expect(await Block.countDocuments()).toBe(0);
});

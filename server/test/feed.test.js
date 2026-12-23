import { readdir } from 'node:fs/promises';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { Comment, Post } from '../src/features/feed/feed.models.js';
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

const picture = () =>
  sharp({ create: { width: 20, height: 10, channels: 3, background: '#ff7a59' } }).png().toBuffer();
const files = async () => (await readdir(server.config.uploadDir).catch(() => [])).length;
const post = async ({ agent }, text = 'Hello') =>
  (await agent.post('/api/posts').field('text', text).expect(201)).body.post;
const withPicture = async ({ agent }, text = '') =>
  (await agent.post('/api/posts').field('text', text).attach('picture', await picture(), 'a.png').expect(201)).body.post;
const comment = async ({ agent }, { id }, text = 'Nice') =>
  (await agent.post(`/api/posts/${id}/comments`).send({ text }).expect(201)).body.comment;
const feed = async ({ agent }, query = '') => (await agent.get(`/api/posts${query}`).expect(200)).body;
const comments = async ({ agent }, { id }) => (await agent.get(`/api/posts/${id}/comments`).expect(200)).body;
const block = ({ agent }, { account }) => agent.put(`/api/people/${account.id}/block`).expect(204);
const leave = ({ agent, account, password }) =>
  agent.delete('/api/account').send({ displayName: account.displayName, password }).expect(204);

test('every route needs a login', async () => {
  const visitor = request.agent(server.app).set('Origin', server.config.appOrigin);
  for (const [method, address] of [
    ['get', '/posts'],
    ['post', '/posts'],
    ['get', `/posts/${missingId}`],
    ['patch', `/posts/${missingId}`],
    ['delete', `/posts/${missingId}`],
    ['get', `/posts/${missingId}/comments`],
    ['post', `/posts/${missingId}/comments`],
    ['patch', `/comments/${missingId}`],
    ['delete', `/comments/${missingId}`],
  ]) {
    expect((await visitor[method](`/api${address}`)).status, address).toBe(401);
  }
});

describe('posts', () => {
  test('are seen by everyone, newest first, with who wrote them', async () => {
    await post(ann, 'First');
    const second = await post(bob, 'Second');
    await comment(ann, second);
    const { posts, hasMore } = await feed(cat);
    expect(hasMore).toBe(false);
    expect(posts.map(({ text }) => text)).toEqual(['Second', 'First']);
    expect(posts[0]).toMatchObject({
      author: { id: bob.account.id, name: 'Bob' },
      pictureUrl: null,
      commentCount: 1,
      isOwn: false,
      editedAt: null,
    });
    expect((await feed(bob)).posts[0].isOwn).toBe(true);
    expect(JSON.stringify(posts)).not.toContain('@');
  });

  test('come 20 at a time, and new ones do not shift the next part', async () => {
    const author = ann.account.id;
    await Post.insertMany(Array.from({ length: 25 }, (_, i) => ({ author, space: 'main', text: `P${i}` })));
    const first = await feed(ann);
    expect(first.posts).toHaveLength(20);
    expect(first.hasMore).toBe(true);
    await post(bob, 'New');
    const second = await feed(ann, `?before=${first.posts.at(-1).id}`);
    expect(second.posts.map(({ text }) => text)).toEqual(['P4', 'P3', 'P2', 'P1', 'P0']);
    expect(second.hasMore).toBe(false);
  });

  test('need a text or a picture', async () => {
    await ann.agent.post('/api/posts').field('text', '  ').expect(400);
    await ann.agent.post('/api/posts').field('text', 'a'.repeat(2001)).expect(400);
    await ann.agent.post('/api/posts').attach('picture', Buffer.from('no'), 'a.png').expect(400);
    expect(await Post.countDocuments()).toBe(0);
    expect(await withPicture(ann)).toMatchObject({ text: '', pictureUrl: expect.stringMatching(/^\/uploads/) });
  });

  test('can be changed only by the writer, and a post without a picture keeps some text', async () => {
    const own = await post(ann);
    await bob.agent.patch(`/api/posts/${own.id}`).send({ text: 'X' }).expect(404);
    const res = await ann.agent.patch(`/api/posts/${own.id}`).send({ text: 'Better' }).expect(200);
    expect(res.body.post).toMatchObject({ text: 'Better', editedAt: expect.any(String) });
    await ann.agent.patch(`/api/posts/${own.id}`).send({ text: ' ' }).expect(400);
    const other = await withPicture(ann, 'Words');
    await ann.agent.patch(`/api/posts/${other.id}`).send({ text: '' }).expect(200);
  });

  test('are deleted by the writer only, with picture and comments', async () => {
    const before = await files();
    const own = await withPicture(ann);
    await comment(bob, own);
    await bob.agent.delete(`/api/posts/${own.id}`).expect(404);
    await ann.agent.delete(`/api/posts/${own.id}`).expect(204);
    expect(await files()).toBe(before);
    expect(await Comment.countDocuments()).toBe(0);
  });

  test('earn 10 points once a day', async () => {
    const add = async () => (await ann.agent.post('/api/posts').field('text', 'Hi')).body.earned?.points;
    expect([await add(), await add()]).toEqual([10, undefined]);
  });
});

describe('comments', () => {
  test('come oldest first, and earn a point', async () => {
    const own = await post(ann);
    const res = await bob.agent.post(`/api/posts/${own.id}/comments`).send({ text: ' One ' });
    expect(res.body).toMatchObject({ comment: { text: 'One', isOwn: true, mayDelete: true }, earned: { points: 1 } });
    await comment(cat, own, 'Two');
    const list = await comments(ann, own);
    expect(list.count).toBe(2);
    expect(list.comments.map(({ text, isOwn, mayDelete }) => [text, isOwn, mayDelete])).toEqual([
      ['One', false, true],
      ['Two', false, true],
    ]);
    expect((await comments(cat, own)).comments[0].mayDelete).toBe(false);
  });

  test.each(['', 'a'.repeat(501), 7])('refuse the text %j', async (text) => {
    const own = await post(ann);
    await bob.agent.post(`/api/posts/${own.id}/comments`).send({ text }).expect(400);
  });

  test('are changed by the writer, and deleted by the writer or the owner of the post', async () => {
    const own = await post(ann);
    const [first, second] = [await comment(bob, own), await comment(bob, own)];
    await ann.agent.patch(`/api/comments/${first.id}`).send({ text: 'X' }).expect(404);
    await bob.agent.patch(`/api/comments/${first.id}`).send({ text: 'Better' }).expect(200);
    await cat.agent.delete(`/api/comments/${first.id}`).expect(404);
    await bob.agent.delete(`/api/comments/${first.id}`).expect(204);
    await ann.agent.delete(`/api/comments/${second.id}`).expect(204);
    expect((await comments(ann, own)).count).toBe(0);
  });

  test('one added while its post is being deleted is not left behind', async () => {
    const own = await post(ann);
    const create = Comment.create.bind(Comment);
    vi.spyOn(Comment, 'create').mockImplementationOnce(async (value) => {
      await ann.agent.delete(`/api/posts/${own.id}`).expect(204);
      return create(value);
    });
    await bob.agent.post(`/api/posts/${own.id}/comments`).send({ text: 'Late' }).expect(404);
    expect(await Comment.countDocuments()).toBe(0);
  });
});

test('blocking hides posts and comments both ways, also from the counts', async () => {
  const anns = await post(ann, 'Of Ann');
  const cats = await post(cat, 'Of Cat');
  await comment(ann, cats);
  const bobs = await comment(bob, cats);
  await block(bob, ann);
  expect((await feed(bob)).posts.map(({ text, commentCount }) => [text, commentCount])).toEqual([['Of Cat', 1]]);
  await bob.agent.get(`/api/posts/${anns.id}`).expect(404);
  await bob.agent.post(`/api/posts/${anns.id}/comments`).send({ text: 'Hi' }).expect(404);
  await bob.agent.get(`/api/posts/${anns.id}/comments`).expect(404);
  expect((await comments(ann, cats)).comments.map(({ id }) => id)).not.toContain(bobs.id);
  expect(await comments(ann, cats)).toMatchObject({ count: 1 });
});

test('another space has its own feed', async () => {
  const own = await post(ann);
  await User.updateOne({ _id: bob.account.id }, { space: 'demo-1' });
  expect((await feed(bob)).posts).toEqual([]);
  await bob.agent.get(`/api/posts/${own.id}`).expect(404);
});

test('everything goes with the account: posts, their comments, own comments and pictures', async () => {
  const before = await files();
  const own = await withPicture(ann);
  const other = await post(bob);
  await comment(bob, own);
  await comment(ann, other);
  await comment(cat, other);
  await leave(ann);
  expect(await Post.countDocuments()).toBe(1);
  expect((await comments(bob, other)).comments).toMatchObject([{ author: { name: 'Cat' } }]);
  expect(await Comment.countDocuments()).toBe(1);
  expect(await files()).toBe(before);
});

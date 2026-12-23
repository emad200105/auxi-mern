import { access, readdir } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { findUser, onAccountDelete } from '../src/features/accounts/accounts.service.js';
import { User } from '../src/features/accounts/user.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let app;
let removeCleanups = [];

beforeAll(async () => {
  server = await startTestApp();
  app = server.app;
});

beforeEach(() => server.clear());

afterEach(() => {
  for (const remove of removeCleanups) remove();
  removeCleanups = [];
  vi.restoreAllMocks();
});

afterAll(() => server.close());

const agentFor = (target) => request.agent(target).set('Origin', server.config.appOrigin);
const sessions = () => server.mongoClient.db().collection('sessions');
const remove = (agent, body) => agent.delete('/api/account').send(body);
const logInAs = (email, password) =>
  agentFor(app).post('/api/account/login').send({ email, password });
const savedFile = (url) => path.join(server.config.uploadDir, path.basename(url));
const filesNow = async () => (await readdir(server.config.uploadDir).catch(() => [])).sort();
const picture = () =>
  sharp({ create: { width: 10, height: 10, channels: 3, background: '#ff7a59' } })
    .png()
    .toBuffer();
const upload = async (agent) =>
  agent.put('/api/account/picture').attach('picture', await picture(), 'photo.png');

function cleanup(name, fn) {
  removeCleanups.push(onAccountDelete(name, fn));
}

// A second device: the same account, its own cookie.
async function loggedIn(email, password, target = app) {
  const agent = agentFor(target);
  await agent.post('/api/account/login').send({ email, password }).expect(200);
  return agent;
}

describe('deleting your account', () => {
  test.each([
    ['displayName', { password: 'password123' }],
    ['displayName', { displayName: 'Someone Else', password: 'password123' }],
    ['displayName', { displayName: 'sam smith', password: 'password123' }],
    ['password', { displayName: 'Sam Smith' }],
    ['password', { displayName: 'Sam Smith', password: '' }],
    ['password', { displayName: 'Sam Smith', password: 'wrong-password' }],
    ['password', { displayName: 'Sam Smith', password: 'a'.repeat(129) }],
  ])('needs the exact display name and the right password: bad %s in %j', async (field, body) => {
    const spy = vi.fn();
    cleanup('spy', spy);
    const { agent } = await registeredAgent(app, { displayName: 'Sam Smith' });

    const res = await remove(agent, body);

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect(spy).not.toHaveBeenCalled();
    expect(await User.countDocuments()).toBe(1);
    await agent.get('/api/account').expect(200);
  });

  test.each([null, 12345678])('asks in plain words for a password sent as %j', async (password) => {
    const { agent, account } = await registeredAgent(app);

    const res = await remove(agent, { displayName: account.displayName, password });

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({ password: 'Enter your password.' });
  });

  test('spaces around and inside the typed name are tidied first', async () => {
    const { agent, password } = await registeredAgent(app, { displayName: 'Sam Smith' });

    await remove(agent, { displayName: '  Sam    Smith ', password }).expect(204);
  });

  test('an account without a password needs only the name', async () => {
    const { agent, account } = await registeredAgent(app);
    await User.updateOne({}, { $unset: { passwordHash: 1 } });

    await remove(agent, { displayName: account.displayName }).expect(204);

    expect(await User.countDocuments()).toBe(0);
  });

  test('removes the account, its picture and every session', async () => {
    const { agent, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    const uploaded = await upload(agent);
    expect(uploaded.status).toBe(200);
    const file = savedFile(uploaded.body.account.pictureUrl);
    await access(file);

    const res = await remove(agent, { displayName: account.displayName, password });

    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^auxi\.sid=;/);
    await expect(access(file)).rejects.toThrow('ENOENT');
    expect(await User.countDocuments()).toBe(0);
    expect(await sessions().countDocuments()).toBe(0);
    await other.get('/api/account').expect(401);
    await agent.get('/api/account').expect(401);
  });

  test('still succeeds when the picture file cannot be deleted', async () => {
    const { agent, account, password } = await registeredAgent(app);
    await User.updateOne({}, { picture: { key: 'a.webp', url: '/uploads/a.webp' } });
    vi.spyOn(app.locals.pictures, 'remove').mockRejectedValue(new Error('disk trouble'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    expect(await User.countDocuments()).toBe(0);
    expect(log).toHaveBeenCalledOnce();
  });

  test('removes a picture uploaded from another device during the deletion', async () => {
    const { agent, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    await upload(agent);
    let latest;
    // Cleanups run after the deleting request has read the account, and once more
    // when it is gone.
    cleanup('upload meanwhile', async () => {
      latest ??= (await upload(other)).body.account.pictureUrl;
    });

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    await expect(access(savedFile(latest))).rejects.toThrow('ENOENT');
  });

  test('an upload that finishes after the account is gone leaves no file', async () => {
    const { agent, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    const before = await filesNow();
    const { save } = app.locals.pictures;
    // The account is deleted after the file is written, before it is recorded.
    vi.spyOn(app.locals.pictures, 'save').mockImplementation(async (buffer) => {
      const saved = await save(buffer);
      await remove(agent, { displayName: account.displayName, password }).expect(204);
      return saved;
    });

    const res = await upload(other);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('not_logged_in');
    expect(await filesNow()).toEqual(before);
  });

  test("another person's account is untouched", async () => {
    const { agent, account, password } = await registeredAgent(app);
    const { agent: theirs, account: them } = await registeredAgent(app);

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    await theirs.get('/api/account').expect(200);
    await logInAs(them.email, 'password123').expect(200);
  });

  test('cleanups run in order with the user id, before and after the account goes', async () => {
    const calls = [];
    cleanup('first', async (userId) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      calls.push(['first', String(userId), await User.countDocuments()]);
    });
    cleanup('second', async (userId) => {
      calls.push(['second', String(userId), await User.countDocuments()]);
    });
    const { agent, account, password } = await registeredAgent(app);

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    expect(calls).toEqual([
      ['first', account.id, 1],
      ['second', account.id, 1],
      ['first', account.id, 0],
      ['second', account.id, 0],
    ]);
  });

  test('removes what a running request added after its cleanup', async () => {
    const notes = server.mongoClient.db().collection('notes');
    cleanup('notes', (userId) => notes.deleteMany({ userId }));
    // Runs after the notes were removed, while the account is still there.
    cleanup('a late note', async (userId) => {
      if (await User.exists({ _id: userId })) await notes.insertOne({ userId });
    });
    const { agent, account, password } = await registeredAgent(app);

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    expect(await notes.countDocuments()).toBe(0);
  });

  test('a cleanup that fails once the account is gone is only logged', async () => {
    const trouble = new Error('cleanup trouble');
    cleanup('failing', vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(trouble));
    const next = vi.fn();
    cleanup('next', next);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { agent, account, password } = await registeredAgent(app);

    const res = await remove(agent, { displayName: account.displayName, password });

    expect(res.status).toBe(204);
    expect(res.headers['set-cookie'][0]).toMatch(/^auxi\.sid=;/);
    expect(log.mock.calls).toEqual([[trouble]]);
    expect(next).toHaveBeenCalledTimes(2);
    expect(await User.countDocuments()).toBe(0);
    expect(await sessions().countDocuments()).toBe(0);
  });

  test('still succeeds when the other sessions cannot be removed', async () => {
    const { agent, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    const trouble = new Error('database trouble');
    const { deleteMany } = mongoose.mongo.Collection.prototype;
    vi.spyOn(mongoose.mongo.Collection.prototype, 'deleteMany').mockImplementation(
      function deleteManyExceptSessions(...args) {
        if (this.collectionName === 'sessions') return Promise.reject(trouble);
        return deleteMany.apply(this, args);
      },
    );
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    expect(log.mock.calls).toEqual([[trouble]]);
    await other.get('/api/account').expect(401);
  });

  test('registering a name again replaces its cleanup', async () => {
    const old = vi.fn();
    const replacement = vi.fn();
    cleanup('cards', old);
    cleanup('cards', replacement);
    const { agent, account, password } = await registeredAgent(app);

    await remove(agent, { displayName: account.displayName, password }).expect(204);

    expect(old).not.toHaveBeenCalled();
    expect(replacement).toHaveBeenCalled();
  });

  test('if a cleanup fails the account stays, so it can be retried', async () => {
    const spy = vi.fn().mockRejectedValueOnce(new Error('cleanup trouble'));
    cleanup('spy', spy);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { agent, account, password } = await registeredAgent(app);
    const body = { displayName: account.displayName, password };
    const file = savedFile((await upload(agent)).body.account.pictureUrl);

    const res = await remove(agent, body);

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('server_error');
    await access(file);
    await agent.get('/api/account').expect(200);
    await logInAs(account.email, password).expect(200);
    expect(spy).toHaveBeenCalledOnce();
    await remove(agent, body).expect(204);
    expect(await User.countDocuments()).toBe(0);
  });

  test('a session left behind by a deleted account is logged out, not an error', async () => {
    const { agent } = await registeredAgent(app);
    await User.deleteMany({});

    const res = await agent.get('/api/account');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('not_logged_in');
    expect(await sessions().countDocuments()).toBe(0);
  });

  test('the 11th attempt is stopped', async () => {
    const config = { ...server.config, attemptLimits: true };
    const limited = createApp({ config, mongoClient: server.mongoClient, findUser });
    const { agent, account, password } = await registeredAgent(limited);
    const body = { displayName: account.displayName, password: 'wrong-password' };
    for (let attempt = 1; attempt <= 10; attempt++) {
      await remove(agent, body).expect(400);
    }

    const res = await remove(agent, { ...body, password });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_attempts');
  });
});

import argon2 from 'argon2';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { findUser } from '../src/features/accounts/accounts.service.js';
import { registeredAgent, startTestApp } from './helpers.js';

// What happens when the login changes while another request is still running. The
// agents keep cookies like a browser does.
let server;
let app;
let sessions;
let photo;

beforeAll(async () => {
  server = await startTestApp();
  app = server.app;
  sessions = server.mongoClient.db().collection('sessions');
  photo = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#ff7a59' } })
    .png()
    .toBuffer();
});

beforeEach(() => server.clear());
afterEach(() => vi.restoreAllMocks());
afterAll(() => server.close());

const ownName = async (agent) => (await agent.get('/api/account')).body.account?.displayName;
const sessionIds = async () => (await sessions.find().toArray()).map(({ _id }) => _id);

const changePassword = (agent, currentPassword, newPassword = 'another password') =>
  agent.put('/api/account/password').send({ currentPassword, newPassword });

// Makes the next call of `target[method]` wait. `reached` resolves once it is made.
function hold(target, method) {
  const original = target[method].bind(target);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const reached = new Promise((resolve) => {
    vi.spyOn(target, method).mockImplementationOnce(async (...args) => {
      resolve();
      await gate;
      return original(...args);
    });
  });
  return { reached, release };
}

// Starts an upload and stops it just before the picture is saved.
async function startUpload(agent) {
  const { reached, release } = hold(app.locals.pictures, 'save');
  // `then` is what makes supertest send the request.
  const answer = agent
    .put('/api/account/picture')
    .attach('picture', photo, 'photo.png')
    .then((res) => res);
  await reached;
  return () => {
    release();
    return answer;
  };
}

describe('an upload that finishes after its session has ended', () => {
  test('leaves the new cookie of a password change alone', async () => {
    const { agent, account, password } = await registeredAgent(app);
    const [oldSession] = await sessionIds();
    const finishUpload = await startUpload(agent);

    await changePassword(agent, password).expect(204);
    const upload = await finishUpload();

    expect(upload.status).toBe(200);
    expect(upload.headers['set-cookie']).toBeUndefined();
    expect(await ownName(agent)).toBe(account.displayName);
    const now = await sessionIds();
    expect(now).toHaveLength(1);
    expect(now).not.toContain(oldSession);
  });

  test('leaves the cookie of the next person alone', async () => {
    const ann = await registeredAgent(app);
    await ann.agent.post('/api/account/logout').expect(204);
    const { agent } = await registeredAgent(app);
    const [oldSession] = await sessionIds();
    const finishUpload = await startUpload(agent);

    await agent.post('/api/account/logout').expect(204);
    await agent
      .post('/api/account/login')
      .send({ email: ann.account.email, password: ann.password })
      .expect(200);
    await finishUpload();

    expect(await ownName(agent)).toBe(ann.account.displayName);
    const now = await sessionIds();
    expect(now).toHaveLength(1);
    expect(now).not.toContain(oldSession);
  });
});

describe('an account check that overlaps a password change leaves the new cookie alone', () => {
  test.each([
    ['before', 200],
    ['after', 401],
  ])('when it reads the account %s the change', async (moment, expected) => {
    const steps = { before() {}, after() {} };
    const { config, mongoClient } = server;
    const slowApp = createApp({
      config,
      mongoClient,
      findUser: async (id) => {
        await steps.after();
        const user = await findUser(id);
        await steps.before();
        return user;
      },
    });
    const { agent, account, password } = await registeredAgent(slowApp);
    const { reached, release } = hold(steps, moment);
    const check = agent.get('/api/account').then((res) => res);
    await reached;

    await changePassword(agent, password).expect(204);
    release();

    expect((await check).status).toBe(expected);
    expect((await check).headers['set-cookie']).toBeUndefined();
    expect(await ownName(agent)).toBe(account.displayName);
  });
});

test('a login with the old password that finishes after a change is worth nothing', async () => {
  const { agent, account, password } = await registeredAgent(app);
  const other = request.agent(app).set('Origin', server.config.appOrigin);
  // The login has read the account, and now checks the password.
  const { reached, release } = hold(argon2, 'verify');
  const login = other
    .post('/api/account/login')
    .send({ email: account.email, password })
    .then((res) => res);
  await reached;

  await changePassword(agent, password).expect(204);
  release();
  await login;

  const res = await other.get('/api/account');
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('not_logged_in');
  expect(await ownName(agent)).toBe(account.displayName);
});

test('of two password changes at once, only one counts', async () => {
  const { agent: slow, account, password } = await registeredAgent(app);
  const quick = request.agent(app).set('Origin', server.config.appOrigin);
  const logIn = (agent, typed) =>
    agent.post('/api/account/login').send({ email: account.email, password: typed });
  await logIn(quick, password).expect(200);
  // The slow one has checked the old password, but not saved the new one.
  const { reached, release } = hold(argon2, 'hash');
  const slowChange = changePassword(slow, password, 'slow password').then((res) => res);
  await reached;

  await changePassword(quick, password, 'quick password').expect(204);
  release();
  const res = await slowChange;

  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('not_logged_in');
  await quick.get('/api/account').expect(200);
  await slow.get('/api/account').expect(401);
  await logIn(slow, 'slow password').expect(401);
  await logIn(slow, 'quick password').expect(200);
});

describe('staying logged in', () => {
  const day = 24 * 60 * 60 * 1000;

  test('opening the app starts the 30 days again', async () => {
    const { agent } = await registeredAgent(app);
    const [oldSession] = await sessionIds();
    await sessions.updateOne({}, { $set: { expires: new Date(Date.now() + day) } });

    const res = await agent.get('/api/account').expect(200);

    const [cookie] = res.headers['set-cookie'];
    expect(cookie).toMatch(/^auxi\.sid=.*HttpOnly.*SameSite=Lax/i);
    const expires = Date.parse(cookie.match(/Expires=([^;]+)/)[1]);
    expect(expires - Date.now()).toBeGreaterThan(29 * day);
    await vi.waitFor(async () => {
      const session = await sessions.findOne();
      expect(session.expires - Date.now()).toBeGreaterThan(29 * day);
    });
    // The renewed cookie works, and is still for the same session.
    await agent.get('/api/account').expect(200);
    expect(await sessionIds()).toEqual([oldSession]);
  });

  test('any other request keeps the session in the database alive', async () => {
    const { agent } = await registeredAgent(app);
    await sessions.updateOne({}, { $set: { expires: new Date(Date.now() + day) } });

    await agent.patch('/api/account').send({ timeZone: 'Asia/Dhaka' }).expect(200);

    await vi.waitFor(async () => {
      const session = await sessions.findOne();
      expect(session.expires - Date.now()).toBeGreaterThan(29 * day);
    });
  });
});

import sharp from 'sharp';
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

// Makes `target[method]` wait. `reached` resolves once it is called.
function hold(target, method) {
  const original = target[method].bind(target);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const reached = new Promise((resolve) => {
    vi.spyOn(target, method).mockImplementation(async (...args) => {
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

    await agent
      .put('/api/account/password')
      .send({ currentPassword: password, newPassword: 'another password' })
      .expect(204);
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

test('an account check does not renew a session that ended while it was running', async () => {
  const accounts = { findUser };
  const { config, mongoClient } = server;
  const slowApp = createApp({
    config,
    mongoClient,
    findUser: (id) => accounts.findUser(id),
  });
  const { agent, account, password } = await registeredAgent(slowApp);
  const { reached, release } = hold(accounts, 'findUser');
  const check = agent.get('/api/account').then((res) => res);
  await reached;
  accounts.findUser.mockImplementation(findUser);

  await agent
    .put('/api/account/password')
    .send({ currentPassword: password, newPassword: 'another password' })
    .expect(204);
  release();

  expect((await check).headers['set-cookie']).toBeUndefined();
  expect(await ownName(agent)).toBe(account.displayName);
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

import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { findUser } from '../src/features/accounts/accounts.service.js';
import { User } from '../src/features/accounts/user.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let app;

beforeAll(async () => {
  server = await startTestApp();
  app = server.app;
});

beforeEach(() => server.clear());

afterEach(() => vi.restoreAllMocks());

afterAll(() => server.close());

const sessions = () => server.mongoClient.db().collection('sessions');
const agentFor = (target) => request.agent(target).set('Origin', server.config.appOrigin);

// A second device: the same account, its own cookie.
async function loggedIn(email, password, target = app) {
  const agent = agentFor(target);
  await agent.post('/api/account/login').send({ email, password }).expect(200);
  return agent;
}

describe('changing settings', () => {
  test('saves a new name and time zone', async () => {
    const { agent } = await registeredAgent(app);

    const res = await agent
      .patch('/api/account')
      .send({ displayName: '  New    Name ', timeZone: 'Asia/Dhaka' });
    const own = await agent.get('/api/account');

    expect(res.status).toBe(200);
    expect(res.body.account).toMatchObject({
      displayName: 'New Name',
      timeZone: 'Asia/Dhaka',
      hasPassword: true,
    });
    expect(own.body).toEqual(res.body);
  });

  test('changing only the capitals of your own name works', async () => {
    const { agent } = await registeredAgent(app, { displayName: 'Sam' });

    const res = await agent.patch('/api/account').send({ displayName: 'SAM' });

    expect(res.status).toBe(200);
    expect(res.body.account.displayName).toBe('SAM');
  });

  test("cannot take another person's name", async () => {
    await registeredAgent(app, { displayName: 'Sam' });
    const { agent, account } = await registeredAgent(app);

    const res = await agent.patch('/api/account').send({ displayName: 'sAm' });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'name_taken',
      message: 'That display name is taken.',
      fields: { displayName: 'That display name is taken.' },
    });
    expect((await agent.get('/api/account')).body.account).toEqual(account);
  });

  test("cannot copy another person's name by adding a joiner", async () => {
    await registeredAgent(app, { displayName: 'SamOne' });
    const { agent } = await registeredAgent(app);

    const res = await agent.patch('/api/account').send({ displayName: 'Sam\u200DOne' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('name_taken');
  });

  test.each([
    ['displayName', { displayName: 'ab' }],
    ['displayName', { displayName: null }],
    ['timeZone', { timeZone: 'Mars/Base' }],
    ['timeZone', { timeZone: 7 }],
  ])('refuses a bad %s: %j', async (field, changes) => {
    const { agent, account } = await registeredAgent(app);

    const res = await agent.patch('/api/account').send(changes);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_input');
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    expect((await agent.get('/api/account')).body.account).toEqual(account);
  });

  test.each([{}, { points: 1000 }])('refuses %j, which changes nothing', async (changes) => {
    const { agent } = await registeredAgent(app);

    const res = await agent.patch('/api/account').send(changes);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_input');
  });

  test('ignores fields it did not ask for', async () => {
    const { agent } = await registeredAgent(app);

    const res = await agent.patch('/api/account').send({
      timeZone: 'Asia/Dhaka',
      points: 1000,
      space: 'demo',
      email: 'other@example.com',
      passwordHash: 'chosen',
    });

    const stored = await User.findOne().select('+passwordHash').lean();
    expect(res.status).toBe(200);
    expect(stored).toMatchObject({ points: 0, space: 'main', timeZone: 'Asia/Dhaka' });
    expect(stored.email).not.toBe('other@example.com');
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
  });
});

describe('changing the password', () => {
  const change = (agent, currentPassword, newPassword = 'new-password') =>
    agent.put('/api/account/password').send({ currentPassword, newPassword });

  test('needs the current one', async () => {
    const { agent, account, password } = await registeredAgent(app);

    const res = await change(agent, 'wrong-password');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('wrong_password');
    expect(Object.keys(res.body.error.fields)).toEqual(['currentPassword']);
    await loggedIn(account.email, password);
  });

  test.each(['1234567', 'a'.repeat(129)])(
    'the new one follows the registration rules: %s',
    async (newPassword) => {
      const { agent, password } = await registeredAgent(app);

      const res = await change(agent, password, newPassword);

      expect(res.status).toBe(400);
      expect(Object.keys(res.body.error.fields)).toEqual(['newPassword']);
    },
  );

  test('replaces the old password', async () => {
    const { agent, account, password } = await registeredAgent(app);

    const res = await change(agent, password);

    expect(res.status).toBe(204);
    await loggedIn(account.email, 'new-password');
    await agentFor(app)
      .post('/api/account/login')
      .send({ email: account.email, password })
      .expect(401);
  });

  test('logs out other devices but not this one', async () => {
    const { agent: here, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    const { agent: someoneElse } = await registeredAgent(app);

    await change(here, password).expect(204);

    expect((await here.get('/api/account')).status).toBe(200);
    expect((await other.get('/api/account')).status).toBe(401);
    expect((await someoneElse.get('/api/account')).status).toBe(200);
  });

  test('works even if the old sessions cannot be removed, and they are useless', async () => {
    const { agent: here, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    const trouble = new Error('database trouble');
    vi.spyOn(mongoose.mongo.Collection.prototype, 'deleteMany').mockRejectedValueOnce(trouble);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    await change(here, password).expect(204);

    expect(log.mock.calls).toEqual([[trouble]]);
    expect(await sessions().countDocuments()).toBe(2);
    await here.get('/api/account').expect(200);
    const refused = await other.get('/api/account').expect(401);
    expect(refused.body.error.code).toBe('not_logged_in');
    // Refusing it also removed it.
    expect(await sessions().countDocuments()).toBe(1);
  });

  test('accounts and sessions from before password versions keep working', async () => {
    const { agent: here, account, password } = await registeredAgent(app);
    const other = await loggedIn(account.email, password);
    await User.collection.updateMany({}, { $unset: { passwordVersion: 1 } });
    await sessions().updateMany({}, { $unset: { 'session.passwordVersion': 1 } });
    await here.get('/api/account').expect(200);
    // The old session stays behind, so only its version can stop it.
    vi.spyOn(mongoose.mongo.Collection.prototype, 'deleteMany').mockRejectedValueOnce(new Error());
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await change(here, password).expect(204);

    await here.get('/api/account').expect(200);
    await other.get('/api/account').expect(401);
  });

  test('gives this device a new session id', async () => {
    const { agent, password } = await registeredAgent(app);
    const res = await agent.get('/api/account');
    const before = res.headers['set-cookie'][0].split(';')[0];

    const changed = await change(agent, password);
    const after = changed.headers['set-cookie'][0].split(';')[0];
    const old = await request(app).get('/api/account').set('Cookie', before);

    expect(after).not.toBe(before);
    expect(old.status).toBe(401);
  });

  test('is not possible for an account without one', async () => {
    const { agent } = await registeredAgent(app);
    await User.updateOne({}, { $unset: { passwordHash: 1 } });

    const res = await change(agent, 'anything');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('no_password');
  });

  test('the 11th attempt is stopped, even from another device', async () => {
    const config = { ...server.config, attemptLimits: true };
    const limited = createApp({ config, mongoClient: server.mongoClient, findUser });
    const { agent: first, account, password } = await registeredAgent(limited);
    const second = await loggedIn(account.email, password, limited);
    for (let attempt = 1; attempt <= 10; attempt++) {
      await change(first, 'wrong-password').expect(400);
    }

    const res = await change(second, password);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_attempts');
  });
});

describe('limits for one account', () => {
  // As in production, where the address comes from the proxy's header.
  const limitedApp = () => {
    const config = { ...server.config, attemptLimits: true, isProduction: true };
    return createApp({ config, mongoClient: server.mongoClient, findUser });
  };

  test.each([
    ['password changes', 10, 'put', '/api/account/password'],
    ['account deletions', 10, 'delete', '/api/account'],
    ['picture uploads', 20, 'put', '/api/account/picture'],
  ])('%s are counted across addresses', async (_, max, method, url) => {
    const limited = limitedApp();
    const { agent } = await registeredAgent(limited);
    const { agent: someoneElse } = await registeredAgent(limited);
    const attempt = (who, address) => who[method](url).set('X-Forwarded-For', address).send({});
    for (let count = 1; count <= max; count++) {
      await attempt(agent, '203.0.113.1').expect(400);
    }

    expect((await attempt(agent, '203.0.113.2')).status).toBe(429);
    // The second address itself is not what stopped it.
    expect((await attempt(someoneElse, '203.0.113.2')).status).toBe(400);
  });
});

describe('settings need a login', () => {
  test.each([
    ['patch', '/api/account'],
    ['put', '/api/account/password'],
    ['put', '/api/account/picture'],
    ['delete', '/api/account/picture'],
    ['delete', '/api/account'],
  ])('%s %s', async (method, url) => {
    const res = await agentFor(app)[method](url).send({});

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('not_logged_in');
  });
});

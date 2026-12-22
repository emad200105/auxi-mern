import { MongoStore } from 'connect-mongo';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { attemptLimit } from '../src/shared/limits.js';
import { requireUser } from '../src/shared/requireUser.js';
import { endSessions, logIn, logOut } from '../src/shared/session.js';
import { validateBody } from '../src/shared/validate.js';
import { startTestApp } from './helpers.js';

const userId = '64b7f0000000000000000001';
const users = new Map();
const lateErrors = [];
const findUser = async (id) => users.get(id);

function extraRoutes(app) {
  const reply = (req, res) => res.json({ ok: true });
  app.get('/api/test/read', reply);
  app.options('/api/test/read', reply);
  app.post('/api/test/echo', (req, res) => res.json(req.body));
  app.put('/api/test/echo', reply);
  app.patch('/api/test/echo', reply);
  app.delete('/api/test/echo', reply);

  const schema = z.object({ name: z.string().trim().min(3, 'Too short') });
  app.post('/api/test/named', validateBody(schema), (req, res) => res.json(req.body));

  const limit = { windowMs: 60_000, max: 3 };
  app.post('/api/test/limited', attemptLimit(limit), reply);
  const byEmail = attemptLimit({ ...limit, key: (req) => req.body.email });
  app.post('/api/test/limited-by-email', byEmail, reply);

  app.post('/api/test/visit', (req, res) => {
    req.session.seen = true;
    res.json({});
  });
  app.post('/api/test/log-in', async (req, res) => {
    await logIn(req, { _id: { toString: () => userId }, passwordVersion: 0 });
    res.json({});
  });
  app.post('/api/test/log-out', async (req, res) => {
    await logOut(req, res);
    res.json({});
  });
  app.get('/api/test/me', requireUser, (req, res) => res.json(req.user));

  // The session is ended by another request while this one is still running.
  app.get('/api/test/ended-meanwhile', async (req, res) => {
    await endSessions(server.mongoClient, req.session.userId);
    res.json({ ok: true });
  });
  // Sees what goes wrong after a reply has been sent.
  app.use((error, req, res, next) => {
    lateErrors.push(error);
    next(error);
  });
}

let server;
let app;
let limitedApp;
let secureApp;
let sessions;

const secureOrigin = 'https://auxi.example';

beforeAll(async () => {
  server = await startTestApp({ extraRoutes, findUser });
  app = server.app;
  const { config, mongoClient } = server;
  const build = (overrides) =>
    createApp({ config: { ...config, ...overrides }, mongoClient, extraRoutes, findUser });
  limitedApp = build({ attemptLimits: true });
  secureApp = build({ isProduction: true, secureCookies: true, appOrigin: secureOrigin });
  sessions = mongoClient.db().collection('sessions');
});

beforeEach(async () => {
  await server.clear();
  users.clear();
  lateErrors.length = 0;
  users.set(userId, { displayName: 'Sam' });
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => server.close());

const post = (url, target = app) =>
  request(target).post(url).set('Origin', server.config.appOrigin);
const cookieOf = (res) => res.headers['set-cookie']?.[0].split(';')[0];
const logInCookie = async () => cookieOf(await post('/api/test/log-in'));
const getMe = (cookie) => request(app).get('/api/test/me').set('Cookie', cookie);

describe('changes from other sites', () => {
  test.each(['post', 'put', 'patch', 'delete'])('%s from another site is refused', async (method) => {
    const res = await request(app)[method]('/api/test/echo').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('wrong_origin');
  });

  test('a change with no Origin header is refused', async () => {
    const res = await request(app).post('/api/test/echo').send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('wrong_origin');
  });

  test('an address that only starts like ours is refused', async () => {
    const origin = `${server.config.appOrigin}.evil.example`;
    const res = await request(app).post('/api/test/echo').set('Origin', origin).send({});
    expect(res.status).toBe(403);
  });

  test('a change from our own site is let through', async () => {
    const res = await post('/api/test/echo').send({ a: 1 });
    expect(res.body).toEqual({ a: 1 });
  });

  test.each(['get', 'head', 'options'])('%s does not need an Origin header', async (method) => {
    const res = await request(app)[method]('/api/test/read');
    expect(res.status).toBe(200);
  });
});

describe('checking input', () => {
  test('invalid input names the field', async () => {
    const res = await post('/api/test/named').send({ name: 'ab' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_input');
    expect(res.body.error.fields).toEqual({ name: 'Too short' });
  });

  test('a request with no body still names the field', async () => {
    const res = await post('/api/test/named');
    expect(res.status).toBe(400);
    expect(res.body.error.fields.name).toEqual(expect.any(String));
  });

  test('the route gets the parsed value', async () => {
    const res = await post('/api/test/named').send({ name: '  Sam  ', extra: true });
    expect(res.body).toEqual({ name: 'Sam' });
  });
});

describe('attempt limits', () => {
  test('the limit stops the 4th attempt when max is 3', async () => {
    for (let attempt = 1; attempt <= 3; attempt++) {
      expect((await post('/api/test/limited', limitedApp)).status).toBe(200);
    }
    const res = await post('/api/test/limited', limitedApp);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_attempts');
  });

  test('a key function counts each value separately', async () => {
    const attempt = (email) => post('/api/test/limited-by-email', limitedApp).send({ email });
    for (let count = 1; count <= 3; count++) await attempt('a@example.com');

    expect((await attempt('a@example.com')).status).toBe(429);
    expect((await attempt('b@example.com')).status).toBe(200);
  });

  test('nothing is limited when limits are off', async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect((await post('/api/test/limited')).status).toBe(200);
    }
  });
});

describe('sessions', () => {
  test('the session cookie is protected', async () => {
    const res = await request(secureApp)
      .post('/api/test/log-in')
      .set('Origin', secureOrigin)
      .set('X-Forwarded-Proto', 'https');
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^auxi\.sid=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Secure/i);
  });

  test('logging in changes the session id', async () => {
    const before = cookieOf(await post('/api/test/visit'));
    const after = cookieOf(await post('/api/test/log-in').set('Cookie', before));

    expect(before).toBeDefined();
    expect(after).not.toBe(before);
    expect(await sessions.countDocuments()).toBe(1);
  });

  test('the user id is stored as readable text for 30 days', async () => {
    await logInCookie();

    const stored = await sessions.findOne();
    expect(stored.session.userId).toBe(userId);
    const days = (stored.expires - Date.now()) / (24 * 60 * 60 * 1000);
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);
  });

  test('a visitor who never logs in gets no session', async () => {
    const res = await request(app).get('/api/test/read').set('Cookie', 'auxi.sid=made-up');
    await post('/api/test/echo').send({});

    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await sessions.countDocuments()).toBe(0);
  });

  test('only asking for the account renews the cookie', async () => {
    const cookie = await logInCookie();

    const other = await request(app).get('/api/test/read').set('Cookie', cookie);
    const account = await request(app).get('/api/account').set('Cookie', cookie);

    expect(other.headers['set-cookie']).toBeUndefined();
    expect(cookieOf(account)).toBe(cookie);
    expect(account.headers['set-cookie'][0]).toMatch(/Expires=/);
  });

  test('the health check does not load the session', async () => {
    const cookie = await logInCookie();

    const res = await request(app).get('/api/health').set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('the clearing cookie stays Secure when cookies are secure', async () => {
    const overHttps = (url) =>
      request(secureApp).post(url).set('Origin', secureOrigin).set('X-Forwarded-Proto', 'https');
    const cookie = cookieOf(await overHttps('/api/test/log-in'));

    const res = await overHttps('/api/test/log-out').set('Cookie', cookie);

    expect(res.headers['set-cookie'][0]).toMatch(/^auxi\.sid=;.*Secure/i);
  });

  test('a session ended while a request was running is not an error', async () => {
    const res = await request(app)
      .get('/api/test/ended-meanwhile')
      .set('Cookie', await logInCookie());
    // The error would be passed on just after the reply.
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(res.body).toEqual({ ok: true });
    expect(lateErrors).toEqual([]);
    expect(await sessions.countDocuments()).toBe(0);
  });

  test('other trouble with the session store is still reported', async () => {
    const trouble = new Error('database trouble');
    vi.spyOn(MongoStore.prototype, 'touch')
      .mockImplementation((sid, data, callback) => callback(trouble));
    const { config, mongoClient } = server;
    const broken = createApp({ config, mongoClient, extraRoutes, findUser });
    const cookie = await logInCookie();

    await request(broken).get('/api/test/read').set('Cookie', cookie);

    await vi.waitFor(() => expect(lateErrors).toEqual([trouble]));
  });

  test('logging out ends the session and clears the cookie', async () => {
    const cookie = await logInCookie();

    const res = await post('/api/test/log-out').set('Cookie', cookie);

    const cleared = res.headers['set-cookie'][0];
    expect(cleared).toMatch(/^auxi\.sid=;/);
    expect(cleared).toMatch(/Path=\//);
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(cleared).toMatch(/HttpOnly/i);
    expect(cleared).toMatch(/SameSite=Lax/i);
    expect(await sessions.countDocuments()).toBe(0);
  });
});

describe('the login check', () => {
  const expectNotLoggedIn = (res) => {
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('not_logged_in');
  };

  test('a visitor is refused', async () => {
    expectNotLoggedIn(await request(app).get('/api/test/me'));
  });

  test('a logged-in user is passed to the route', async () => {
    const res = await getMe(await logInCookie());
    expect(res.body).toEqual({ displayName: 'Sam' });
  });

  test.each([
    ['of a deleted account', () => users.clear()],
    ['from before a password change', () => users.set(userId, { passwordVersion: 1 })],
  ])('the session %s is ended', async (_, change) => {
    const cookie = await logInCookie();
    change();

    const res = await getMe(cookie);

    expectNotLoggedIn(res);
    // The browser may already hold the cookie of a newer login.
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await sessions.countDocuments()).toBe(0);
  });
});

import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { registeredAgent, startTestApp } from './helpers.js';

let server;
let claims;
let sentToGoogle;
beforeAll(async () => {
  server = await startTestApp({ config: { googleClientId: 'our-id', googleClientSecret: 'our-secret' } });
});
afterAll(() => server.close());
beforeEach(async () => {
  await server.clear();
  claims = { sub: 'g1', email: 'Nadia@Gmail.com', email_verified: true, name: 'Nadia' };
  sentToGoogle = [];
  // Stands in for Google's token address.
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (address, { body }) => {
    sentToGoogle.push([address, Object.fromEntries(body)]);
    const token = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return Response.json({ id_token: `x.${token}.x` });
  });
});
afterEach(() => vi.restoreAllMocks());

const visitor = () => request.agent(server.app).set('Origin', server.config.appOrigin);

// Goes to Google and back, and gives the address it leads to.
async function goThrough(agent, how = 'login', changes = {}) {
  const { body } = await agent.post(`/api/google/${how}`).expect(200);
  const asked = new URL(body.url).searchParams;
  const now = Math.floor(Date.now() / 1000);
  claims = {
    ...claims,
    iss: 'https://accounts.google.com',
    aud: 'our-id',
    exp: now + 600,
    nonce: asked.get('nonce'),
    ...changes.claims,
  };
  const query = { code: 'the-code', state: asked.get('state'), ...changes.query };
  const res = await agent.get('/api/google/callback').query(query).expect(302);
  return res.headers.location;
}
const register = (agent, displayName = 'Nadia') =>
  agent.post('/api/google/register').send({ displayName, timeZone: 'Asia/Dhaka' });

test('is only offered when it is set up', async () => {
  expect((await visitor().get('/api/google')).body).toEqual({ isAvailable: true });
});

test('asks Google with secrets that change every time, and keeps them from the address', async () => {
  const urls = [];
  for (let i = 0; i < 2; i++) urls.push((await visitor().post('/api/google/login')).body.url);
  const [first, second] = urls.map((url) => new URL(url).searchParams);
  expect(first.get('redirect_uri')).toBe(`${server.config.appOrigin}/api/google/callback`);
  for (const name of ['state', 'nonce', 'code_challenge']) {
    expect(first.get(name)).toHaveLength(43);
    expect(first.get(name)).not.toBe(second.get(name));
  }
  expect(urls[0]).not.toContain('our-secret');
});

test('someone new chooses a name, and is known the next time', async () => {
  const agent = visitor();
  expect(await goThrough(agent)).toBe('/register/google');
  expect((await agent.get('/api/google/newcomer')).body).toEqual({ email: 'Nadia@Gmail.com', name: 'Nadia' });
  await agent.get('/api/account').expect(401);
  await register(agent, 'x').expect(400);
  const { account } = (await register(agent).expect(201)).body;
  expect(account).toMatchObject({ email: 'nadia@gmail.com', hasGoogle: true, hasPassword: false });
  await agent.get('/api/account').expect(200);
  await agent.get('/api/google/newcomer').expect(410);

  const again = visitor();
  expect(await goThrough(again)).toBe('/');
  expect((await again.get('/api/account')).body.account.id).toBe(account.id);
  expect(sentToGoogle[0]).toMatchObject([
    'https://oauth2.googleapis.com/token',
    { code: 'the-code', client_secret: 'our-secret', code_verifier: expect.any(String) },
  ]);
});

test('an email that has a password account is not taken over', async () => {
  await registeredAgent(server.app, { email: 'nadia@gmail.com' });
  const agent = visitor();
  expect(await goThrough(agent)).toBe('/login?google=email-taken');
  await register(agent).expect(410);
  await agent.get('/api/account').expect(401);
});

test('an email that Google has not confirmed is refused', async () => {
  claims.email_verified = false;
  expect(await goThrough(visitor())).toBe('/login?google=unverified');
});

describe('an answer that does not belong to this login', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

  test.each([
    ['another state', { query: { state: 'x' } }],
    ['no code, as after Cancel', { query: { code: undefined, error: 'access_denied' } }],
    ['another nonce', { claims: { nonce: 'x' } }],
    ['another website', { claims: { aud: 'x' } }],
    ['another sender', { claims: { iss: 'https://evil.example' } }],
    ['an old token', { claims: { exp: 1 } }],
  ])('is refused: %s', async (_, changes) => {
    const agent = visitor();
    expect(await goThrough(agent, 'login', changes)).toBe('/login?google=failed');
    await agent.get('/api/account').expect(401);
  });

  test('is refused in a browser that did not begin it, and with a changed cookie', async () => {
    const { body } = await visitor().post('/api/google/login');
    const state = new URL(body.url).searchParams.get('state');
    const callback = (agent) => agent.get('/api/google/callback').query({ code: 'c', state });
    expect((await callback(visitor())).headers.location).toBe('/login?google=failed');
    const forged = Buffer.from(JSON.stringify({ value: { state }, endsAt: Date.now() + 1e6 }));
    const res = await callback(visitor()).set('Cookie', `auxi.google=${forged.toString('base64url')}.x`);
    expect(res.headers.location).toBe('/login?google=failed');
    expect(sentToGoogle).toEqual([]);
  });
});

describe('connecting', () => {
  test('adds Google to an account, and it can be taken off again', async () => {
    const ann = await registeredAgent(server.app);
    expect(await goThrough(ann.agent, 'connect')).toBe('/settings?google=connected');
    expect((await ann.agent.get('/api/account')).body.account.hasGoogle).toBe(true);
    expect(await goThrough(visitor())).toBe('/');
    await ann.agent.delete('/api/google').expect(204);
    expect((await User.findById(ann.account.id)).googleId).toBeUndefined();
  });

  test('refuses a Google account that belongs to someone else', async () => {
    await goThrough((await registeredAgent(server.app)).agent, 'connect');
    const bob = await registeredAgent(server.app);
    expect(await goThrough(bob.agent, 'connect')).toBe('/settings?google=taken');
  });

  test('needs a login, and stays with the one who began', async () => {
    await visitor().post('/api/google/connect').expect(401);
    const { agent } = await registeredAgent(server.app);
    const { body } = await agent.post('/api/google/connect').expect(200);
    await agent.post('/api/account/logout').expect(204);
    const state = new URL(body.url).searchParams.get('state');
    claims = { ...claims, iss: 'accounts.google.com', aud: 'our-id', exp: Date.now(), nonce: new URL(body.url).searchParams.get('nonce') };
    const res = await agent.get('/api/google/callback').query({ code: 'c', state });
    expect(res.headers.location).toBe('/login');
    expect(await User.countDocuments({ googleId: 'g1' })).toBe(0);
  });

  test('cannot be undone when Google is the only way in', async () => {
    const agent = visitor();
    await goThrough(agent);
    await register(agent);
    await agent.delete('/api/google').expect(400);
  });

  test('is not for a demo', async () => {
    const agent = visitor();
    await agent.post('/api/demo').send({}).expect(201);
    await agent.post('/api/google/connect').expect(403);
  });
});

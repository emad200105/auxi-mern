import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { User } from '../src/features/accounts/user.model.js';
import { findUser } from '../src/features/accounts/accounts.service.js';
import { requireUser } from '../src/shared/requireUser.js';
import { registeredAgent, startTestApp } from './helpers.js';

const sam = {
  email: 'sam@example.com',
  displayName: 'Sam',
  password: 'password123',
  timeZone: 'Europe/London',
};

let server;
let app;

beforeAll(async () => {
  server = await startTestApp({
    // The mistake a new route could make: sending the user as it is.
    extraRoutes: (target) => {
      target.get('/api/test/careless', requireUser, (req, res) => res.json(req.user));
    },
  });
  app = server.app;
});

beforeEach(() => server.clear());

afterAll(() => server.close());

const post = (url, body, target = app) =>
  request(target).post(url).set('Origin', server.config.appOrigin).send(body);
const register = (details) => post('/api/account/register', { ...sam, ...details });
const logIn = (email, password = sam.password, target) =>
  post('/api/account/login', { email, password }, target);
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];

describe('registering', () => {
  test('logs the person in and never returns the password', async () => {
    const agent = request.agent(app).set('Origin', server.config.appOrigin);

    const res = await agent.post('/api/account/register').send(sam);
    const own = await agent.get('/api/account');

    expect(res.status).toBe(201);
    expect(own.status).toBe(200);
    for (const reply of [res, own]) {
      expect(JSON.stringify(reply.body)).not.toMatch(/password123|passwordHash|argon2/);
    }
    expect(res.body.account).toEqual({
      id: expect.any(String),
      email: 'sam@example.com',
      displayName: 'Sam',
      pictureUrl: null,
      timeZone: 'Europe/London',
      points: 0,
      hasPassword: true,
      hasGoogle: false,
      demoEndsAt: null,
    });
    expect(own.body).toEqual(res.body);
  });

  test('stores an Argon2id hash in the main space', async () => {
    await register();

    const stored = await User.findOne().select('+passwordHash').lean();

    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored).toMatchObject({ space: 'main', displayNameKey: 'sam' });
  });

  test('the password hash is only loaded when asked for', async () => {
    await register();

    const stored = await User.findOne().lean();

    expect(stored).not.toHaveProperty('passwordHash');
  });

  test('a route that sends the user as it is does not give the password hash away', async () => {
    const { agent, account } = await registeredAgent(app);

    const res = await agent.get('/api/test/careless').expect(200);

    expect(res.body).toMatchObject({ _id: account.id, displayName: account.displayName });
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('passwordVersion');
  });

  test('tidies the email and the display name', async () => {
    const res = await register({ email: '  Sam@Example.COM ', displayName: '  Sam    Smith ' });

    expect(res.body.account).toMatchObject({
      email: 'sam@example.com',
      displayName: 'Sam Smith',
    });
  });

  test.each([
    ['email', { email: 'nope' }],
    ['email', { email: `${'a'.repeat(64)}@${'abcdefghi.'.repeat(19)}com` }],
    ['email', { email: 5 }],
    ['displayName', { displayName: 'ab' }],
    ['displayName', { displayName: '  a   ' }],
    ['displayName', { displayName: 'a'.repeat(25) }],
    ['displayName', { displayName: 'Sam\u0007' }],
    ['displayName', { displayName: 'Sam\nSmith' }],
    ['displayName', { displayName: 'Sa\u200Bm' }],
    ['displayName', { displayName: 'Sam\u202E' }],
    ['displayName', { displayName: '\uFEFFSam' }],
    ['displayName', { displayName: 'Sam\uD800' }],
    ['displayName', { displayName: '\u3164\u3164\u3164' }],
    ['displayName', { displayName: '\u2800 \u115F' }],
    ['displayName', { displayName: '\u200D\u200C\u200D' }],
    // Four characters as typed, two once each accent is joined to its letter.
    ['displayName', { displayName: 'a\u0301e\u0301' }],
    ['password', { password: '1234567' }],
    ['password', { password: 'a'.repeat(129) }],
  ])('rejects a bad %s: %j', async (field, details) => {
    const res = await register(details);

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual([field]);
    // A sentence a person can act on, not the checking library's own wording.
    expect(res.body.error.fields[field]).toMatch(/^[A-Z][^:]*\.$/);
    expect(await User.countDocuments()).toBe(0);
  });

  test.each([
    ['a Bengali name', '\u09B0\u200D\u09CD\u09AF\u09BE\u09AC'],
    ['a Persian name', '\u0639\u0644\u06CC\u200C\u0631\u0636\u0627'],
    ['a family emoji', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'],
    ['an emoji with a variation selector', 'Sam \u2764\uFE0F\u200D\u{1F525}'],
    ['a profession emoji with a skin tone', 'Sam \u{1F469}\u{1F3FD}\u200D\u{1F4BB}'],
  ])('allows joiners inside %s', async (_, name) => {
    const res = await register({ displayName: name });

    expect(res.status).toBe(201);
    expect(res.body.account.displayName).toBe(name);
  });

  test.each([
    ['SamOne', 'Sam\u200DOne'],
    ['Sam\u200COne', 'samone'],
    ['Sam', 'Sam\uFE0F'],
    ['Sam', '\u200DSam\u200C'],
    // Hidden characters beside a space must not leave a spare space behind.
    ['Sam', '\u200D Sam'],
    ['Sam', 'Sam \u200C'],
    ['Sam One', 'Sam \u200D One'],
    ['Sam', 'Sam \u3164'],
    ['Sam', 'Sam\u2800'],
  ])('%j and %j count as the same name', async (first, second) => {
    await register({ displayName: first });

    const res = await register({ email: 'other@example.com', displayName: second });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('name_taken');
  });

  test('counts and compares names with accents the same however they were typed', async () => {
    const res = await register({ displayName: 'e\u0301'.repeat(24) });
    const again = await register({ email: 'other@example.com', displayName: '\u00C9'.repeat(24) });

    expect(res.body.account.displayName).toBe('\u00E9'.repeat(24));
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('name_taken');
  });

  test('says what to do about a short password', async () => {
    const res = await register({ password: '1234567' });

    expect(res.body.error.fields.password).toBe('Use at least 8 characters.');
  });

  test('accepts values exactly at the limits, keeping spaces in the password', async () => {
    const password = ' 123456 ';
    const res = await register({ displayName: ` ${'a'.repeat(24)} `, password });

    expect(res.status).toBe(201);
    expect((await logIn(sam.email, password)).status).toBe(200);
    expect((await logIn(sam.email, password.trim())).status).toBe(401);
  });

  test('ignores fields it did not ask for', async () => {
    const res = await register({
      points: 1000,
      space: 'demo',
      googleId: 'someone',
      displayNameKey: 'other',
      passwordHash: 'chosen',
      picture: { url: 'https://evil.example/x.png' },
    });

    const stored = await User.findOne().select('+passwordHash').lean();
    expect(res.body.account).toMatchObject({ points: 0, pictureUrl: null });
    expect(stored).toMatchObject({ points: 0, space: 'main', displayNameKey: 'sam' });
    expect(stored.googleId).toBeUndefined();
    expect(stored.picture?.url).toBeUndefined();
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
  });

  test.each([
    ['Mars/Base', 'UTC'],
    [undefined, 'UTC'],
    [7, 'UTC'],
    ['Asia/Dhaka', 'Asia/Dhaka'],
  ])('time zone %j is saved as %s', async (timeZone, saved) => {
    const res = await register({ timeZone });

    expect(res.status).toBe(201);
    expect(res.body.account.timeZone).toBe(saved);
  });

  test('refuses an email that is taken, ignoring capitals', async () => {
    await register();

    const res = await register({ email: 'SAM@example.com', displayName: 'Other' });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'email_taken',
      message: 'That email is already registered.',
      fields: { email: 'That email is already registered.' },
    });
  });

  test('refuses a display name that is taken, ignoring capitals', async () => {
    await register();

    const res = await register({ email: 'other@example.com', displayName: 'sAM' });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'name_taken',
      message: 'That display name is taken.',
      fields: { displayName: 'That display name is taken.' },
    });
  });

  test('a clash on anything else is an unexpected error, not a taken name', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await User.collection.createIndex({ timeZone: 1 }, { unique: true });
    try {
      await register();
      const res = await register({ email: 'other@example.com', displayName: 'Other' });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('server_error');
      expect(log).toHaveBeenCalledWith(expect.objectContaining({ code: 11000 }));
    } finally {
      await User.collection.dropIndex('timeZone_1');
      log.mockRestore();
    }
  });

  test.each([
    ['the same details', {}, {}],
    ['the same email', { displayName: 'First' }, { displayName: 'Second' }],
    ['the same name', { email: 'a@example.com' }, { email: 'b@example.com' }],
  ])('two registrations at the same moment with %s: one wins', async (_, first, second) => {
    const results = await Promise.all([register(first), register(second)]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
  });

  test('several accounts may have no email', async () => {
    await User.create({ displayName: 'Ann', displayNameKey: 'ann' });
    await User.create({ displayName: 'Bob', displayNameKey: 'bob' });

    const stored = await User.find().lean();
    expect(stored).toHaveLength(2);
    for (const user of stored) expect(user).not.toHaveProperty('email');
  });

  // The unique index skips a missing email, but would count two nulls as the same.
  test('an email cannot be stored as null', async () => {
    const nobody = { email: null, displayName: 'Ann', displayNameKey: 'ann' };

    await expect(User.create(nobody)).rejects.toThrow('email');
  });

  test('while logged in, switches to the new account', async () => {
    const { agent } = await registeredAgent(app);

    await agent.post('/api/account/register').send(sam);
    const res = await agent.get('/api/account');

    expect(res.body.account.displayName).toBe('Sam');
  });
});

describe('logging in', () => {
  test('ignores capitals and spaces around the email', async () => {
    await register();

    const res = await logIn('  SAM@Example.com ');
    const own = await request(app).get('/api/account').set('Cookie', cookieOf(res));

    expect(res.status).toBe(200);
    expect(res.body.account).toMatchObject({ displayName: 'Sam', hasPassword: true });
    expect(own.body).toEqual(res.body);
  });

  test('wrong password and unknown email give the same answer', async () => {
    await register();

    const wrong = await logIn(sam.email, 'wrong-password');
    const unknown = await logIn('nobody@example.com');

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toEqual({
      code: 'wrong_login',
      message: 'Email or password is incorrect',
    });
    expect(unknown.body).toEqual(wrong.body);
  });

  test('an account without a password cannot be logged in to with one', async () => {
    await User.create({ email: sam.email, displayName: 'Sam', displayNameKey: 'sam' });

    const res = await logIn(sam.email);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('wrong_login');
  });

  test('finds the account through the email index, not by reading every account', async () => {
    await register();

    const explained = await User.findOne({ email: sam.email }).select('+passwordHash').explain();
    const plan = JSON.stringify(explained.queryPlanner.winningPlan);

    expect(plan).toContain('IXSCAN');
    expect(plan).toContain('email_1');
    expect(plan).not.toContain('COLLSCAN');
  });

  test('refuses an email longer than any account can have', async () => {
    const res = await logIn(`${'a'.repeat(250)}@b.co`);

    expect(res.status).toBe(400);
    expect(res.body.error.fields.email).toBe('Use at most 254 characters.');
  });

  test.each(['/api/account/login', '/api/account/register'])(
    '%s refuses a password that is not text',
    async (url) => {
      await register();

      const res = await post(url, { ...sam, password: { $ne: null } });

      expect(res.status).toBe(400);
      expect(res.body.error.fields.password).toBe('Enter your password.');
    },
  );

  test('asks for what is missing', async () => {
    const res = await post('/api/account/login', {});

    expect(res.status).toBe(400);
    expect(res.body.error.fields).toEqual({
      email: 'Enter your email address.',
      password: 'Enter your password.',
    });
  });
});

describe('the own account', () => {
  test('needs a login', async () => {
    const res = await request(app).get('/api/account');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('not_logged_in');
  });

  test.each(['not-an-id', 'abcdefghijkl', '64b7f0000000000000000001', undefined])(
    'looking up the id %j finds nobody, without an error',
    async (id) => {
      expect(await findUser(id)).toBeNull();
    },
  );
});

describe('logging out', () => {
  test('makes the old cookie useless', async () => {
    const cookie = cookieOf(await register());

    const res = await post('/api/account/logout').set('Cookie', cookie);
    const after = await request(app).get('/api/account').set('Cookie', cookie);

    expect(res.status).toBe(204);
    expect(after.status).toBe(401);
  });

  test('is fine when already logged out', async () => {
    expect((await post('/api/account/logout')).status).toBe(204);
  });
});

describe('attempt limits', () => {
  let limited;

  // A new app each time, so one test's attempts are not counted in the next.
  beforeEach(() => {
    const config = { ...server.config, attemptLimits: true };
    limited = createApp({ config, mongoClient: server.mongoClient, findUser });
  });

  test('the 11th login for one email is stopped, however it is typed', async () => {
    await register();
    for (let attempt = 1; attempt <= 10; attempt++) {
      expect((await logIn(sam.email, 'wrong-password', limited)).status).toBe(401);
    }

    const res = await logIn('  SAM@Example.com ', sam.password, limited);

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_attempts');
    expect((await logIn('other@example.com', sam.password, limited)).status).toBe(401);
  });

  test('very long emails are counted by their first 254 characters only', async () => {
    const start = 'a'.repeat(254);
    for (let attempt = 1; attempt <= 10; attempt++) {
      expect((await logIn(`${start}${attempt}`, sam.password, limited)).status).toBe(400);
    }

    expect((await logIn(`${start}other`, sam.password, limited)).status).toBe(429);
  });

  // Fifty password checks, slow by design, can pass the usual 5 seconds on a busy machine.
  test('the 51st login from one address is stopped, whatever the email', async () => {
    for (let attempt = 1; attempt <= 50; attempt++) {
      const res = await logIn(`person${attempt}@example.com`, sam.password, limited);
      expect(res.status).toBe(401);
    }

    const res = await logIn('one-more@example.com', sam.password, limited);

    expect(res.status).toBe(429);
  }, 20_000);

  test.each([undefined, 5, null, ['a@example.com'], { toString: 1 }])(
    'a login with the email %j is refused politely',
    async (email) => {
      const res = await logIn(email, sam.password, limited);

      expect(res.status).toBe(400);
    },
  );

  test('the 11th registration from one address is stopped', async () => {
    for (let attempt = 1; attempt <= 10; attempt++) {
      expect((await post('/api/account/register', {}, limited)).status).toBe(400);
    }

    const res = await post('/api/account/register', sam, limited);

    expect(res.status).toBe(429);
    expect(await User.countDocuments()).toBe(0);
  });
});

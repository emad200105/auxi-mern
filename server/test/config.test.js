import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { loadConfig } from '../src/shared/config.js';

const required = { MONGO_URL: 'mongodb://x', SESSION_SECRET: 'secret' };
const production = {
  ...required,
  NODE_ENV: 'production',
  APP_ORIGIN: 'https://auxi.example',
  SESSION_SECRET: 'x'.repeat(32),
};
const rootDir = fileURLToPath(new URL('../..', import.meta.url));

test('config refuses to start without a session secret', () => {
  expect(() => loadConfig({ MONGO_URL: 'mongodb://x' })).toThrow(/SESSION_SECRET/);
});

test('config refuses to start without a database address', () => {
  expect(() => loadConfig({ SESSION_SECRET: 'secret' })).toThrow(/MONGO_URL/);
});

test('uses defaults for everything else', () => {
  expect(loadConfig(required)).toEqual({
    nodeEnv: 'development',
    isProduction: false,
    port: 4000,
    proxyCount: 1,
    mongoUrl: 'mongodb://x',
    sessionSecret: 'secret',
    appOrigin: 'http://localhost:5173',
    secureCookies: false,
    attemptLimits: true,
    demoAnswerMs: 1500,
    googleClientId: null,
    googleClientSecret: null,
    cloudinary: null,
    uploadDir: path.join(rootDir, 'uploads'),
  });
});

test('reads the given values', () => {
  const config = loadConfig({ ...production, PORT: '8080', UPLOAD_DIR: '/var/pictures' });
  expect(config).toMatchObject({
    nodeEnv: 'production',
    isProduction: true,
    port: 8080,
    appOrigin: 'https://auxi.example',
    secureCookies: true,
    uploadDir: '/var/pictures',
  });
});

test('a slash at the end of APP_ORIGIN is dropped', () => {
  const config = loadConfig({ ...required, APP_ORIGIN: 'https://auxi.example/' });
  expect(config.appOrigin).toBe('https://auxi.example');
});

test.each(['auxi.example', 'localhost:5173'])('refuses the APP_ORIGIN "%s"', (APP_ORIGIN) => {
  expect(() => loadConfig({ ...required, APP_ORIGIN })).toThrow(/APP_ORIGIN/);
});

test.each(['1', '65535'])('accepts the PORT %s', (PORT) => {
  expect(loadConfig({ ...required, PORT }).port).toBe(Number(PORT));
});

test.each(['0', '65536', '-1', '80.5', 'web'])('refuses the PORT "%s"', (PORT) => {
  expect(() => loadConfig({ ...required, PORT })).toThrow(/PORT/);
});

describe('in production', () => {
  test('APP_ORIGIN must be given', () => {
    expect(() => loadConfig({ ...required, NODE_ENV: 'production' })).toThrow(/APP_ORIGIN/);
  });

  test('APP_ORIGIN must use https', () => {
    const env = { ...production, APP_ORIGIN: 'http://auxi.example' };
    expect(() => loadConfig(env)).toThrow(/https/);
  });

  test('SESSION_SECRET must have at least 32 characters', () => {
    const env = { ...production, SESSION_SECRET: 'x'.repeat(31) };
    expect(() => loadConfig(env)).toThrow(
      'SESSION_SECRET must be at least 32 characters long in production',
    );
    expect(loadConfig(production).sessionSecret).toBe('x'.repeat(32));
  });

  test.each(['http://localhost:4000', 'http://127.0.0.1:4000'])('allows %s', (APP_ORIGIN) => {
    expect(loadConfig({ ...production, APP_ORIGIN }).secureCookies).toBe(false);
  });
});

describe('ATTEMPT_LIMITS=off', () => {
  test.each(['http://localhost:4000', 'http://127.0.0.1:4000'])('works on %s', (APP_ORIGIN) => {
    const config = loadConfig({ ...required, APP_ORIGIN, ATTEMPT_LIMITS: 'off' });
    expect(config.attemptLimits).toBe(false);
  });

  test.each(['https://auxi.example', 'http://localhost.evil.example'])(
    'is refused on %s',
    (APP_ORIGIN) => {
      const env = { ...required, APP_ORIGIN, ATTEMPT_LIMITS: 'off' };
      expect(() => loadConfig(env)).toThrow(/ATTEMPT_LIMITS/);
    },
  );
});

test('reads the settings for hosting', () => {
  const { APP_ORIGIN, ...rest } = production;
  expect(APP_ORIGIN).toBeTruthy();
  const config = loadConfig({
    ...rest,
    RENDER_EXTERNAL_URL: 'https://auxi.onrender.com',
    CLOUDINARY_URL: 'cloudinary://123:se%2Fcret@my-cloud',
    GOOGLE_CLIENT_ID: 'id',
    GOOGLE_CLIENT_SECRET: 'secret',
  });
  expect(config).toMatchObject({
    appOrigin: 'https://auxi.onrender.com',
    cloudinary: { cloudName: 'my-cloud', apiKey: '123', apiSecret: 'se/cret' },
    googleClientId: 'id',
    googleClientSecret: 'secret',
  });
});

test.each([
  [{ CLOUDINARY_URL: 'https://x' }, /CLOUDINARY_URL/],
  [{ CLOUDINARY_URL: 'cloudinary://my-cloud' }, /CLOUDINARY_URL/],
  [{ GOOGLE_CLIENT_ID: 'id' }, /together/],
  [{ PROXY_COUNT: '-1' }, /PROXY_COUNT/],
  [{ PROXY_COUNT: 'all' }, /PROXY_COUNT/],
])('refuses a wrong setting: %j', (env, message) => {
  expect(() => loadConfig({ ...required, ...env })).toThrow(message);
});

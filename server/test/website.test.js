import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/shared/config.js';

const env = { MONGO_URL: 'mongodb://unused', SESSION_SECRET: 'test-secret' };
let clientDir;

beforeAll(async () => {
  clientDir = await mkdtemp(path.join(tmpdir(), 'auxi-client-'));
  await writeFile(path.join(clientDir, 'index.html'), '<h1>Auxi</h1>');
  await writeFile(path.join(clientDir, 'app.js'), 'console.log("app");');
});

afterAll(() => rm(clientDir, { recursive: true }));

function productionApp() {
  const config = loadConfig({ ...env, NODE_ENV: 'production', APP_ORIGIN: 'https://auxi.example' });
  return createApp({ config, clientDir });
}

test('production serves the built files', async () => {
  const res = await request(productionApp()).get('/app.js');
  expect(res.status).toBe(200);
  expect(res.text).toContain('console.log');
});

test.each(['/', '/settings', '/some/deep/page'])('production answers %s with the website', async (url) => {
  const res = await request(productionApp()).get(url);
  expect(res.status).toBe(200);
  expect(res.text).toBe('<h1>Auxi</h1>');
});

test('production still gives the standard error for unknown API addresses', async () => {
  const res = await request(productionApp()).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});

test('outside production the website is not served', async () => {
  const app = createApp({ config: loadConfig(env), clientDir });
  const res = await request(app).get('/');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});

test('only production trusts the proxy in front of it', () => {
  expect(productionApp().get('trust proxy')).toBe(1);
  expect(createApp({ config: loadConfig(env) }).get('trust proxy')).toBe(false);
});

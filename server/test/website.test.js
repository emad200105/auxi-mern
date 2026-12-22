import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/shared/config.js';

const mongoUrl = process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017';
const env = { MONGO_URL: mongoUrl, SESSION_SECRET: 'a test secret of at least 32 characters' };
const production = { ...env, NODE_ENV: 'production', APP_ORIGIN: 'https://auxi.example' };
let clientDir;
let connection;
let productionApp;
let developmentApp;

beforeAll(async () => {
  clientDir = await mkdtemp(path.join(tmpdir(), 'auxi-client-'));
  await writeFile(path.join(clientDir, 'index.html'), '<h1>Auxi</h1>');
  await writeFile(path.join(clientDir, 'app.js'), 'console.log("app");');

  const url = new URL(mongoUrl);
  url.pathname = `auxi-test-website-${randomUUID().slice(0, 8)}`;
  connection = await mongoose.createConnection(url.href).asPromise();
  const mongoClient = connection.getClient();
  productionApp = createApp({ config: loadConfig(production), mongoClient, clientDir });
  developmentApp = createApp({ config: loadConfig(env), mongoClient, clientDir });
});

afterAll(async () => {
  await connection.dropDatabase();
  await connection.close();
  await rm(clientDir, { recursive: true });
});

test('production serves the built files', async () => {
  const res = await request(productionApp).get('/app.js');
  expect(res.status).toBe(200);
  expect(res.text).toContain('console.log');
});

test.each(['/', '/settings', '/some/deep/page'])('production answers %s with the website', async (url) => {
  const res = await request(productionApp).get(url);
  expect(res.status).toBe(200);
  expect(res.text).toBe('<h1>Auxi</h1>');
});

test('production still gives the standard error for unknown API addresses', async () => {
  const res = await request(productionApp).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});

test('outside production the website is not served', async () => {
  const res = await request(developmentApp).get('/');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});

test('only production trusts the proxy in front of it', () => {
  expect(productionApp.get('trust proxy')).toBe(1);
  expect(developmentApp.get('trust proxy')).toBe(false);
});

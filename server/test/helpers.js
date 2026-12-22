import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { findUser as findAccount } from '../src/features/accounts/accounts.service.js';
import { loadConfig } from '../src/shared/config.js';
import { createIndexes } from '../src/shared/createIndexes.js';

const mongoUrl = process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017';

export async function startTestApp({
  config: overrides,
  extraRoutes,
  findUser = findAccount,
} = {}) {
  const config = {
    ...loadConfig({ NODE_ENV: 'test', MONGO_URL: mongoUrl, SESSION_SECRET: 'test-secret' }),
    // Only the tests about limits want them.
    attemptLimits: false,
    uploadDir: await mkdtemp(path.join(tmpdir(), 'auxi-test-')),
    ...overrides,
  };

  // Each test file gets its own database, so files can run at the same time.
  // The name goes in the address because sessions use the address's database.
  const url = new URL(config.mongoUrl);
  url.pathname = `auxi-test-${randomUUID().slice(0, 8)}`;
  await mongoose.connect(url.href);
  await createIndexes();
  const mongoClient = mongoose.connection.getClient();
  const app = createApp({ config, mongoClient, extraRoutes, findUser });

  // Empties the collections but keeps them, so their unique indexes stay.
  async function clear() {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((collection) => collection.deleteMany({})));
  }

  async function close() {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    await rm(config.uploadDir, { recursive: true, force: true });
  }

  return { app, config, mongoClient, close, clear };
}

// A new account, and an agent that is logged in to it and sends our Origin.
export async function registeredAgent(app, overrides) {
  const unique = randomUUID().slice(0, 8);
  const details = {
    email: `${unique}@example.com`,
    displayName: `User ${unique}`,
    password: 'password123',
    ...overrides,
  };
  const agent = request.agent(app).set('Origin', app.locals.config.appOrigin);
  const res = await agent.post('/api/account/register').send(details).expect(201);
  return { agent, account: res.body.account, password: details.password };
}

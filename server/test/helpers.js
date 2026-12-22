import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/shared/config.js';

const mongoUrl = process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017';

export async function startTestApp({ config: overrides, extraRoutes, findUser } = {}) {
  const config = {
    ...loadConfig({ NODE_ENV: 'test', MONGO_URL: mongoUrl, SESSION_SECRET: 'test-secret' }),
    // Only the tests about limits want them.
    attemptLimits: false,
    ...overrides,
  };

  // Each test file gets its own database, so files can run at the same time.
  // The name goes in the address because sessions use the address's database.
  const url = new URL(config.mongoUrl);
  url.pathname = `auxi-test-${randomUUID().slice(0, 8)}`;
  await mongoose.connect(url.href);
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
  }

  return { app, config, mongoClient, close, clear };
}

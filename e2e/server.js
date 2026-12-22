// The server the browser tests use: the built website, an empty database of its own
// and a temporary folder for pictures.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

if (!existsSync(new URL('../client/dist/index.html', import.meta.url))) {
  throw new Error('The website is not built. Run `npm run build` first.');
}

const mongoUrl = new URL(process.env.TEST_MONGO_URL || 'mongodb://127.0.0.1:27017');
mongoUrl.pathname = 'auxi-e2e';

const uploadDir = mkdtempSync(path.join(tmpdir(), 'auxi-e2e-'));
process.on('exit', () => rmSync(uploadDir, { recursive: true, force: true }));

// All of them, so that nothing comes from a developer's .env file.
Object.assign(process.env, {
  NODE_ENV: 'production',
  PORT: '4100',
  APP_ORIGIN: 'http://127.0.0.1:4100',
  MONGO_URL: mongoUrl.href,
  SESSION_SECRET: randomBytes(32).toString('hex'),
  UPLOAD_DIR: uploadDir,
  ATTEMPT_LIMITS: 'off',
});

// Emptied before the server starts, which then creates the unique indexes again.
await mongoose.connect(mongoUrl.href);
await mongoose.connection.dropDatabase();
await mongoose.disconnect();

await import('../server/src/index.js');

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { findUser } from './features/accounts/accounts.service.js';
import { removeOldDemos } from './features/demo/demo.service.js';
import { loadConfig } from './shared/config.js';
import { createIndexes } from './shared/createIndexes.js';

// Not `node --env-file`: with --watch, Node 22 crashes when the file is missing.
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig(process.env);
await mongoose.connect(config.mongoUrl);
await createIndexes();
const app = createApp({ config, mongoClient: mongoose.connection.getClient(), findUser });

const server = app.listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Auxi server listening on http://localhost:${config.port}`);
});
app.locals.live.attach(server);
const stopRemovingDemos = removeOldDemos(app.locals);

function shutDown() {
  server.close(async () => {
    await mongoose.disconnect();
    console.log('Auxi server stopped');
  });
  app.locals.live.stop();
  stopRemovingDemos();
}

process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);

import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFound } from './shared/errors.js';

const builtClientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp({ config, extraRoutes, clientDir = builtClientDir }) {
  const app = express();

  // Render puts one proxy in front of the server; without this every visitor
  // would seem to come from the proxy's address.
  if (config.isProduction) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  extraRoutes?.(app);
  app.use('/api', notFound);

  if (config.isProduction) {
    app.use(express.static(clientDir));
    // The website handles its own addresses, so they all get the same page.
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: clientDir }));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

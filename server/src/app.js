import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { accountRoutes } from './features/accounts/accounts.routes.js';
import { chatRoutes } from './features/chat/chat.routes.js';
import { tellPartners } from './features/chat/chat.service.js';
import { demoRoutes } from './features/demo/demo.routes.js';
import { eventRoutes } from './features/events/events.routes.js';
import { feedRoutes } from './features/feed/feed.routes.js';
import { flashcardRoutes } from './features/flashcards/flashcards.routes.js';
import { createGoogle } from './features/google/google.client.js';
import { googleRoutes } from './features/google/google.routes.js';
import { noteRoutes } from './features/notes/notes.routes.js';
import { peopleRoutes } from './features/people/people.routes.js';
import { taskRoutes } from './features/tasks/tasks.routes.js';
import { timerRoutes } from './features/timer/timer.routes.js';
import { errorHandler, notFound } from './shared/errors.js';
import { createLive } from './shared/live.js';
import { createPictureStore } from './shared/pictures.js';
import { sameOrigin } from './shared/sameOrigin.js';
import { sessionMiddleware } from './shared/session.js';

const builtClientDir = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp({
  config,
  mongoClient,
  findUser,
  extraRoutes,
  clientDir = builtClientDir,
}) {
  const app = express();
  app.locals.config = config;
  app.locals.findUser = findUser;
  app.locals.mongoClient = mongoClient;
  app.locals.pictures = createPictureStore(config);

  const sessions = sessionMiddleware({ config, mongoClient });
  // index.js attaches this to the server. Until then it does nothing.
  const live = createLive({ config, sessions, findUser });
  live.onPresence((userId) => tellPartners(userId, live));
  app.locals.live = live;

  // Without this every visitor would seem to come from the proxy's address.
  if (config.isProduction) app.set('trust proxy', config.proxyCount);

  const imgSrc = ["'self'", 'data:'];
  if (config.cloudinary) imgSrc.push(`https://res.cloudinary.com/${config.cloudinary.cloudName}/`);
  app.use(helmet({ contentSecurityPolicy: { directives: { imgSrc } } }));
  // First, so that errors carry it too: answers can be private and go out of date.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  // Before the sessions, so it answers without reading them. The address is for checking
  // PROXY_COUNT: see docs/deploy.md.
  app.get('/api/health', (req, res) => res.json({ ok: true, yourAddress: req.ip }));
  app.use('/api', sameOrigin(config), sessions);
  app.use('/api/account', accountRoutes());
  app.use('/api/google', googleRoutes({ config, google: createGoogle(config) }));
  app.use('/api/demo', demoRoutes());
  app.use('/api', flashcardRoutes());
  app.use('/api', feedRoutes());
  app.use('/api/notes', noteRoutes());
  app.use('/api/chats', chatRoutes());
  app.use('/api/people', peopleRoutes());
  app.use('/api/timer', timerRoutes());
  app.use('/api/tasks', taskRoutes());
  app.use('/api/events', eventRoutes());
  extraRoutes?.(app);
  app.use('/api', notFound);

  // A picture never changes under its name, so browsers may keep it. A missing one
  // must not fall through to the website below.
  const uploads = express.static(config.uploadDir, {
    immutable: true,
    maxAge: '1y',
    index: false,
    redirect: false,
  });
  app.use('/uploads', uploads, notFound);

  if (config.isProduction) {
    // The build puts a hash into the names of these files, so they never change either. An
    // old page can ask for one that is gone, and must not get the website's page for it.
    const assets = path.join(clientDir, 'assets');
    app.use('/assets', express.static(assets, { immutable: true, maxAge: '1y' }), notFound);
    app.use(express.static(clientDir));
    // The website handles its own addresses, so they all get the same page.
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: clientDir }));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

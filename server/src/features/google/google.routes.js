import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import { attemptLimit } from '../../shared/limits.js';
import { requireUser } from '../../shared/requireUser.js';
import { logIn } from '../../shared/session.js';
import { createSignedCookie } from '../../shared/signedCookie.js';
import { validateBody } from '../../shared/validate.js';
import { displayName, timeZoneOrUtc } from '../accounts/accounts.schemas.js';
import { toOwnAccount } from '../accounts/accounts.service.js';
import {
  connectGoogle,
  disconnectGoogle,
  findByGoogle,
  isEmailTaken,
  registerWithGoogle,
} from './google.service.js';

const newAccountSchema = z.object({ displayName, timeZone: timeZoneOrUtc });

// Logging in with Google goes: POST /login or /connect gives Google's address, Google sends
// the browser to /callback, and that leads back to a page. `?google=` tells that page how
// it went. The session is not used on the way, so nothing is ever written to it.
export function googleRoutes({ config, google }) {
  const router = Router();
  const path = '/api/google';
  // What was begun, until the person is back from Google.
  const begun = createSignedCookie({ name: 'auxi.google', path, minutes: 10, config });
  // Who a new person is, until they have chosen a display name.
  const newcomer = createSignedCookie({ name: 'auxi.newcomer', path, minutes: 30, config });
  const limit = attemptLimit({ windowMs: 15 * 60 * 1000, max: 50 });

  router.get('/', (req, res) => res.json({ isAvailable: google !== null }));
  router.use((req, res, next) => {
    next(google ? undefined : new AppError(404, 'not_found', 'Google sign-in is not set up.'));
  });

  function begin(res, details) {
    const { url, secrets } = google.begin();
    begun.set(res, { ...secrets, ...details });
    res.json({ url });
  }

  router.post('/login', limit, (req, res) => begin(res, {}));
  router.post('/connect', limit, requireUser, (req, res) => {
    if (req.user.demoEndsAt) throw new AppError(403, 'demo', "A demo can't be connected.");
    begin(res, { connectTo: String(req.user._id) });
  });

  router.get('/callback', limit, async (req, res) => {
    const started = begun.read(req);
    begun.clear(res);
    const failedAt = started?.connectTo ? '/settings' : '/login';
    const { code, state } = req.query;
    // Also when the person pressed Cancel at Google.
    if (!started || typeof code !== 'string' || state !== started.state) {
      return res.redirect(`${failedAt}?google=failed`);
    }

    let person;
    try {
      person = await google.finish(code, started);
    } catch (error) {
      console.error(error);
      return res.redirect(`${failedAt}?google=failed`);
    }
    if (started.connectTo) return finishConnecting(req, res, started.connectTo, person);

    const user = await findByGoogle(person);
    if (user) {
      await logIn(req, user);
      return res.redirect('/');
    }
    if (!person.isVerified) return res.redirect('/login?google=unverified');
    if (await isEmailTaken(person)) return res.redirect('/login?google=email-taken');
    newcomer.set(res, person);
    res.redirect('/register/google');
  });

  async function finishConnecting(req, res, userId, person) {
    // Whoever began must still be the one who is logged in.
    const user = req.session.userId === userId && (await req.app.locals.findUser(userId));
    if (!user) return res.redirect('/login');
    try {
      await connectGoogle(user, person);
      res.redirect('/settings?google=connected');
    } catch (error) {
      if (error.code !== 'google_taken') throw error;
      res.redirect('/settings?google=taken');
    }
  }

  function readNewcomer(req) {
    const person = newcomer.read(req);
    if (!person) {
      throw new AppError(410, 'google_expired', 'That took too long. Start again at the login page.');
    }
    return person;
  }

  router.get('/newcomer', (req, res) => {
    const { email, name } = readNewcomer(req);
    res.json({ email, name });
  });
  router.post('/register', limit, validateBody(newAccountSchema), async (req, res) => {
    const user = await registerWithGoogle(readNewcomer(req), req.body);
    newcomer.clear(res);
    await logIn(req, user);
    res.status(201).json({ account: toOwnAccount(user) });
  });

  router.delete('/', requireUser, async (req, res) => {
    await disconnectGoogle(req.user);
    res.status(204).end();
  });

  return router;
}

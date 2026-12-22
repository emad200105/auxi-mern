import { Router } from 'express';
import { accountAndAddressLimits, attemptLimit } from '../../shared/limits.js';
import { readPicture } from '../../shared/pictures.js';
import { requireUser } from '../../shared/requireUser.js';
import { endSessions, logIn, logOut, renewLogin } from '../../shared/session.js';
import { validateBody } from '../../shared/validate.js';
import {
  deleteAccountSchema,
  loginSchema,
  maxEmailLength,
  normalizeEmail,
  passwordSchema,
  registerSchema,
  settingsSchema,
} from './accounts.schemas.js';
import {
  changePassword,
  checkLogin,
  deleteAccount,
  register,
  removePicture,
  setPicture,
  toOwnAccount,
  updateSettings,
} from './accounts.service.js';

const minute = 60 * 1000;

// Runs before the body is checked, so the email may be missing or not text.
function emailKey(req) {
  const email = req.body?.email;
  // Cut short, so a huge value is not kept in memory.
  return typeof email === 'string' ? normalizeEmail(email).slice(0, maxEmailLength) : '';
}

// A function, so that each app counts its own attempts.
export function accountRoutes() {
  const router = Router();
  const registerLimit = attemptLimit({ windowMs: 60 * minute, max: 10 });
  // The second limit stops someone trying one password on many emails.
  const loginLimits = [
    attemptLimit({ windowMs: 15 * minute, max: 50 }),
    attemptLimit({ windowMs: 15 * minute, max: 10, key: emailKey }),
  ];

  const passwordLimits = accountAndAddressLimits({ windowMs: 15 * minute, max: 10 });
  const deleteLimits = accountAndAddressLimits({ windowMs: 15 * minute, max: 10 });
  const pictureLimits = accountAndAddressLimits({ windowMs: 60 * minute, max: 20 });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', registerLimit, validateBody(registerSchema), async (req, res) => {
    const user = await register(req.body);
    await logIn(req, user._id);
    res.status(201).json({ account: toOwnAccount(user) });
  });

  router.post('/login', loginLimits, validateBody(loginSchema), async (req, res) => {
    const user = await checkLogin(req.body);
    await logIn(req, user._id);
    res.json({ account: toOwnAccount(user) });
  });

  router.post('/logout', async (req, res) => {
    await logOut(req, res);
    res.status(204).end();
  });

  // The website asks this each time it is opened or shown again.
  router.get('/', requireUser, async (req, res) => {
    await renewLogin(req, res);
    res.json({ account: toOwnAccount(req.user) });
  });

  router.patch('/', requireUser, validateBody(settingsSchema), async (req, res) => {
    await updateSettings(req.user, req.body);
    res.json({ account: toOwnAccount(req.user) });
  });

  router.delete(
    '/',
    requireUser,
    deleteLimits,
    validateBody(deleteAccountSchema),
    async (req, res) => {
      await deleteAccount(req.user, req.body, req.app.locals.pictures);
      await endSessions(req.app.locals.mongoClient, req.user._id);
      await logOut(req, res);
      res.status(204).end();
    },
  );

  router.put(
    '/password',
    requireUser,
    passwordLimits,
    validateBody(passwordSchema),
    async (req, res) => {
      await changePassword(req.user, req.body);
      // Ends every session, then starts a fresh one for this device.
      await endSessions(req.app.locals.mongoClient, req.user._id);
      await logIn(req, req.user._id);
      res.status(204).end();
    },
  );

  // The login and the limits come first, so a refused upload is never read.
  router.put('/picture', requireUser, pictureLimits, readPicture('picture'), async (req, res) => {
    await setPicture(req.user, req.picture, req.app.locals.pictures);
    res.json({ account: toOwnAccount(req.user) });
  });

  router.delete('/picture', requireUser, async (req, res) => {
    await removePicture(req.user, req.app.locals.pictures);
    res.json({ account: toOwnAccount(req.user) });
  });

  return router;
}

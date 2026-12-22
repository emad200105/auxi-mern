import { Router } from 'express';
import { attemptLimit } from '../../shared/limits.js';
import { requireUser } from '../../shared/requireUser.js';
import { logIn, logOut } from '../../shared/session.js';
import { validateBody } from '../../shared/validate.js';
import {
  loginSchema,
  maxEmailLength,
  normalizeEmail,
  registerSchema,
} from './accounts.schemas.js';
import { checkLogin, register, toOwnAccount } from './accounts.service.js';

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

  router.get('/', requireUser, (req, res) => {
    res.json({ account: toOwnAccount(req.user) });
  });

  return router;
}

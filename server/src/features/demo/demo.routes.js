import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import { attemptLimit } from '../../shared/limits.js';
import { requireUser } from '../../shared/requireUser.js';
import { logIn, logOut } from '../../shared/session.js';
import { validateBody } from '../../shared/validate.js';
import { timeZoneOrUtc } from '../accounts/accounts.schemas.js';
import { toOwnAccount } from '../accounts/accounts.service.js';
import { chooseSamplePicture, openDemo, removeDemo, samplePictures } from './demo.service.js';

const openSchema = z.object({ timeZone: timeZoneOrUtc });
const pictureSchema = z.object({ name: z.enum(samplePictures, 'Choose one of the pictures.') });

function onlyInDemo(req, res, next) {
  if (req.user.demoEndsAt) return next();
  next(new AppError(403, 'not_a_demo', 'This only works in a demo.'));
}

export function demoRoutes() {
  const router = Router();
  const limit = attemptLimit({ windowMs: 60 * 60 * 1000, max: 5 });

  router.post('/', limit, validateBody(openSchema), async (req, res) => {
    const visitor = await openDemo(req.body);
    await logIn(req, visitor);
    res.status(201).json({ account: toOwnAccount(visitor) });
  });

  router.put('/picture', requireUser, onlyInDemo, validateBody(pictureSchema), async (req, res) => {
    await chooseSamplePicture(req.user, req.body.name);
    res.json({ account: toOwnAccount(req.user) });
  });

  router.delete('/', requireUser, onlyInDemo, async (req, res) => {
    await removeDemo(req.user.space, req.app.locals);
    await logOut(req, res);
    res.status(204).end();
  });

  return router;
}

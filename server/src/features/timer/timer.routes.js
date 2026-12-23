import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../../shared/requireUser.js';
import { validateBody } from '../../shared/validate.js';
import { pauseTimer, readTimer, resetTimer, resumeTimer, startTimer } from './timer.service.js';

const startSchema = z.object({
  minutes: z.literal([5, 10, 25], 'Choose 5, 10 or 25 minutes.'),
});

export function timerRoutes() {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (req, res) => res.json(await readTimer(req.user)));
  router.post('/', validateBody(startSchema), async (req, res) => {
    res.status(201).json(await startTimer(req.user, req.body.minutes));
  });
  router.post('/pause', async (req, res) => res.json(await pauseTimer(req.user)));
  router.post('/resume', async (req, res) => res.json(await resumeTimer(req.user)));
  router.delete('/', async (req, res) => res.json(await resetTimer(req.user)));

  return router;
}

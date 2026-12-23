import { Router } from 'express';
import { accountAndAddressLimits } from '../../shared/limits.js';
import { readPicture } from '../../shared/pictures.js';
import { requireUser } from '../../shared/requireUser.js';
import { validateBody } from '../../shared/validate.js';
import { eventSchema } from './events.schemas.js';
import {
  addEvent,
  changeEvent,
  deleteEvent,
  listEvents,
  listNextEvents,
  removeEventPicture,
  setEventPicture,
} from './events.service.js';

export function eventRoutes() {
  const router = Router();
  const pictureLimits = accountAndAddressLimits({ windowMs: 60 * 60 * 1000, max: 30 });
  router.use(requireUser);

  router.get('/', async (req, res) => {
    res.json({ events: await listEvents(req.user, req.query) });
  });

  router.get('/next', async (req, res) => {
    res.json({ events: await listNextEvents(req.user) });
  });

  router.post('/', validateBody(eventSchema), async (req, res) => {
    res.status(201).json({ event: await addEvent(req.user, req.body) });
  });

  // Always the whole event, so what is left out becomes empty.
  router.patch('/:id', validateBody(eventSchema), async (req, res) => {
    res.json({ event: await changeEvent(req.user, req.params.id, req.body) });
  });

  router.delete('/:id', async (req, res) => {
    await deleteEvent(req.user, req.params.id, req.app.locals.pictures);
    res.status(204).end();
  });

  router.put(
    '/:id/picture',
    pictureLimits,
    readPicture('picture', { size: 1600 }),
    async (req, res) => {
      const { pictures } = req.app.locals;
      res.json({ event: await setEventPicture(req.user, req.params.id, req.picture, pictures) });
    },
  );

  router.delete('/:id/picture', async (req, res) => {
    const { pictures } = req.app.locals;
    res.json({ event: await removeEventPicture(req.user, req.params.id, pictures) });
  });

  return router;
}

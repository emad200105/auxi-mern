import { Router } from 'express';
import { accountAndAddressLimits } from '../../shared/limits.js';
import { requireUser } from '../../shared/requireUser.js';
import { readSearch, readSkip } from '../../shared/text.js';
import {
  blockPerson,
  followPerson,
  listBlocked,
  listNotesOf,
  openNoteOf,
  openPerson,
  rankPeople,
  searchPeople,
  unblockPerson,
  unfollowPerson,
} from './people.service.js';

export function peopleRoutes() {
  const router = Router();
  const limits = accountAndAddressLimits({ windowMs: 60 * 60 * 1000, max: 200 });
  router.use(requireUser);

  router.get('/', async (req, res) => {
    res.json({ people: await searchPeople(req.user, readSearch(req.query.search)) });
  });
  router.get('/ranking', async (req, res) => {
    res.json(await rankPeople(req.user, req.query.of));
  });
  router.get('/blocked', async (req, res) => {
    res.json({ people: await listBlocked(req.user) });
  });

  router.get('/:id', async (req, res) => {
    res.json({ person: await openPerson(req.user, req.params.id) });
  });
  router.get('/:id/notes', async (req, res) => {
    res.json(await listNotesOf(req.user, req.params.id, readSkip(req.query.skip)));
  });
  router.get('/:id/notes/:noteId', async (req, res) => {
    res.json({ note: await openNoteOf(req.user, req.params.id, req.params.noteId) });
  });

  // PUT and DELETE, because doing either twice changes nothing more.
  const change = (method, address, action) =>
    router[method](address, limits, async (req, res) => {
      await action(req.user, req.params.id);
      res.status(204).end();
    });
  change('put', '/:id/follow', followPerson);
  change('delete', '/:id/follow', unfollowPerson);
  change('put', '/:id/block', blockPerson);
  change('delete', '/:id/block', unblockPerson);

  return router;
}

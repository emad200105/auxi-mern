import { Router } from 'express';
import { requireUser } from '../../shared/requireUser.js';
import { readSearch, readSkip } from '../../shared/text.js';
import { validateBody } from '../../shared/validate.js';
import { noteChangeSchema, noteSchema } from './notes.schemas.js';
import { addNote, changeNote, deleteNote, listNotes, openNote } from './notes.service.js';

export function noteRoutes() {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (req, res) => {
    const { search, skip } = req.query;
    res.json(await listNotes(req.user, { search: readSearch(search), skip: readSkip(skip) }));
  });

  router.post('/', validateBody(noteSchema), async (req, res) => {
    res.status(201).json({ note: await addNote(req.user, req.body) });
  });

  router.get('/:id', async (req, res) => {
    res.json({ note: await openNote(req.user, req.params.id) });
  });

  router.patch('/:id', validateBody(noteChangeSchema), async (req, res) => {
    res.json({ note: await changeNote(req.user, req.params.id, req.body) });
  });

  router.delete('/:id', async (req, res) => {
    await deleteNote(req.user, req.params.id);
    res.status(204).end();
  });

  return router;
}

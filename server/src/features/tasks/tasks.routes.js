import { Router } from 'express';
import { requireUser } from '../../shared/requireUser.js';
import { validateBody } from '../../shared/validate.js';
import { taskChangeSchema, taskSchema } from './tasks.schemas.js';
import { addTask, changeTask, deleteTask, listTasks } from './tasks.service.js';

export function taskRoutes() {
  const router = Router();
  router.use(requireUser);

  router.get('/', async (req, res) => {
    res.json({ tasks: await listTasks(req.user) });
  });

  router.post('/', validateBody(taskSchema), async (req, res) => {
    res.status(201).json({ task: await addTask(req.user, req.body) });
  });

  router.patch('/:id', validateBody(taskChangeSchema), async (req, res) => {
    res.json({ task: await changeTask(req.user, req.params.id, req.body) });
  });

  router.delete('/:id', async (req, res) => {
    await deleteTask(req.user, req.params.id);
    res.status(204).end();
  });

  return router;
}

import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { accountAndAddressLimits } from '../../shared/limits.js';
import { requireUser } from '../../shared/requireUser.js';
import { validateBody } from '../../shared/validate.js';
import { answerLater } from '../demo/answers.js';
import { deleteMessage, listChats, markRead, openChat, sendMessage } from './chat.service.js';

const messageSchema = z.object({
  text: z
    .string('Write a message.')
    .transform((text) => text.replace(/\r\n?/g, '\n').trim())
    .pipe(z.string().min(1, 'Write a message.').max(2000, 'Use at most 2,000 characters.')),
  clientId: z.uuid(),
});

const readSchema = z.object({
  upTo: z.string().refine(mongoose.isObjectIdOrHexString, 'This is not a message.'),
});

export function chatRoutes() {
  const router = Router();
  const limits = accountAndAddressLimits({ windowMs: 60 * 1000, max: 60 });
  router.use(requireUser);
  const live = (req) => req.app.locals.live;

  router.get('/', async (req, res) => {
    res.json({ chats: await listChats(req.user, live(req)) });
  });
  router.get('/:personId', async (req, res) => {
    res.json(await openChat(req.user, req.params.personId, req.query.before, live(req)));
  });
  router.post('/:personId', limits, validateBody(messageSchema), async (req, res) => {
    const message = await sendMessage(req.user, req.params.personId, req.body, live(req));
    res.status(201).json({ message });
    if (req.user.demoEndsAt) answerLater(req.user, req.params.personId, req.app.locals);
  });
  router.put('/:personId/read', validateBody(readSchema), async (req, res) => {
    await markRead(req.user, req.params.personId, req.body, live(req));
    res.status(204).end();
  });
  router.delete('/messages/:id', async (req, res) => {
    await deleteMessage(req.user, req.params.id, live(req));
    res.status(204).end();
  });

  return router;
}

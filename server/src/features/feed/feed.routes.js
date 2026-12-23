import { Router } from 'express';
import { accountAndAddressLimits } from '../../shared/limits.js';
import { readPicture } from '../../shared/pictures.js';
import { requireUser } from '../../shared/requireUser.js';
import { readSkip } from '../../shared/text.js';
import { validateBody } from '../../shared/validate.js';
import { commentSchema, postSchema } from './feed.schemas.js';
import {
  addComment,
  addPost,
  changeComment,
  changePost,
  deleteComment,
  deletePost,
  listComments,
  listPosts,
  openPost,
} from './feed.service.js';

const hour = 60 * 60 * 1000;

export function feedRoutes() {
  const router = Router();
  const postLimits = accountAndAddressLimits({ windowMs: hour, max: 30 });
  const commentLimits = accountAndAddressLimits({ windowMs: hour, max: 120 });
  router.use(['/posts', '/comments'], requireUser);

  router.get('/posts', async (req, res) => {
    res.json(await listPosts(req.user, req.query.before));
  });
  // A form with a file, so the text comes as a field of that form.
  router.post(
    '/posts',
    postLimits,
    readPicture('picture', { size: 1600, isOptional: true, textFields: 1 }),
    validateBody(postSchema),
    async (req, res) => {
      const { pictures } = req.app.locals;
      res.status(201).json(await addPost(req.user, req.body, req.picture, pictures));
    },
  );
  router.get('/posts/:id', async (req, res) => {
    res.json({ post: await openPost(req.user, req.params.id) });
  });
  router.patch('/posts/:id', validateBody(postSchema), async (req, res) => {
    res.json({ post: await changePost(req.user, req.params.id, req.body) });
  });
  router.delete('/posts/:id', async (req, res) => {
    await deletePost(req.user, req.params.id, req.app.locals.pictures);
    res.status(204).end();
  });

  router.get('/posts/:id/comments', async (req, res) => {
    res.json(await listComments(req.user, req.params.id, readSkip(req.query.skip)));
  });
  router.post(
    '/posts/:id/comments',
    commentLimits,
    validateBody(commentSchema),
    async (req, res) => {
      res.status(201).json(await addComment(req.user, req.params.id, req.body));
    },
  );
  router.patch('/comments/:id', validateBody(commentSchema), async (req, res) => {
    res.json({ comment: await changeComment(req.user, req.params.id, req.body) });
  });
  router.delete('/comments/:id', async (req, res) => {
    await deleteComment(req.user, req.params.id);
    res.status(204).end();
  });

  return router;
}

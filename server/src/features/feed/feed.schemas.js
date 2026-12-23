import { z } from 'zod';

const lines = (missing) =>
  z.string(missing).transform((text) => text.replace(/\r\n?/g, '\n').trim());

// May be empty, because a post can be only a picture: see feed.service.js.
export const postSchema = z.object({
  text: lines('Write something.')
    .pipe(z.string().max(2000, 'Use at most 2,000 characters.'))
    .default(''),
});

export const commentSchema = z.object({
  text: lines('Write a comment.').pipe(
    z.string().min(1, 'Write a comment.').max(500, 'Use at most 500 characters.'),
  ),
});

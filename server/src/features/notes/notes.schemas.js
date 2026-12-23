import { z } from 'zod';
import { oneLine } from '../../shared/text.js';

const text = z
  .string('Write your note as text.')
  .transform((value) => value.replace(/\r\n?/g, '\n'))
  .pipe(z.string().max(20_000, 'Use at most 20,000 characters.'));
const shared = z.boolean('Choose whether to share it.');
const title = oneLine({ missing: 'Give your note a title.', max: 100 });

export const noteSchema = z.object({ title, text, shared: shared.default(false) });

export const noteChangeSchema = z
  .object({ title, text, shared })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Change something first.');

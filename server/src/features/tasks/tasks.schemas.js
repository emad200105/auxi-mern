import { z } from 'zod';
import { oneLine, realDay } from '../../shared/text.js';

const yesOrNo = z.boolean('Choose yes or no.');

const fields = {
  title: oneLine({ missing: 'Say what has to be done.', max: 200 }),
  dueDay: realDay.nullable(),
  urgent: yesOrNo,
  important: yesOrNo,
};

export const taskSchema = z.object({ ...fields, dueDay: fields.dueDay.default(null) });

export const taskChangeSchema = z
  .object({ ...fields, done: yesOrNo })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Change something first.');

import { z } from 'zod';
import { oneLine, realDay } from '../../shared/text.js';

export const eventSchema = z.object({
  title: oneLine({ missing: 'Name the event.', max: 200 }),
  day: realDay,
  time: z
    .string('Choose a time.')
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.')
    .nullable()
    .default(null),
  notes: z
    .string('Write the notes as text.')
    .transform((text) => text.replace(/\r\n?/g, '\n').trimEnd())
    .pipe(z.string().max(1000, 'Use at most 1,000 characters.'))
    .default(''),
});

import { z } from 'zod';
import { choices } from './schedule.js';

const nameMessage = 'Name your deck.';
const sideMessage = 'Write something here.';

// Line breaks and the spaces in front of a line stay, because a card can hold code.
// Empty lines around the text go.
function tidyText(text) {
  return text.replace(/\r\n?/g, '\n').replace(/^\s*\n/, '').trimEnd();
}

const side = z
  .string(sideMessage)
  .transform(tidyText)
  .pipe(z.string().min(1, sideMessage).max(1000, 'Use at most 1,000 characters.'));

export const deckSchema = z.object({
  name: z
    .string(nameMessage)
    .transform((name) => name.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, nameMessage).max(60, 'Use at most 60 characters.')),
});

export const cardSchema = z.object({ front: side, back: side });

export const reviewSchema = z.object({
  choice: z.enum(choices, 'Choose Again, Hard, Good or Easy.'),
});

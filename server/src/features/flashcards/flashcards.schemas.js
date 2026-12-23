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

const lengthOf = (cards) => cards.reduce((sum, { front, back }) => sum + front.length + back.length, 0);

export const manyCardsSchema = z.object({
  cards: z
    .array(cardSchema, 'Add at least one card.')
    .min(1, 'Add at least one card.')
    .max(100, 'Add at most 100 cards at a time.')
    .refine((cards) => lengthOf(cards) <= 20_000, 'Add at most 20,000 characters at a time.'),
});

// Which rating to undo: the count that rating answered with.
export const undoSchema = z.object({
  reviewCount: z.int('Say which rating to undo.').positive('Say which rating to undo.'),
});

export const reviewSchema = z.object({
  choice: z.enum(choices, 'Choose Again, Hard, Good or Easy.'),
});

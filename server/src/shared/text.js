import { z } from 'zod';

// A short text on one line, such as a title: spaces around it go, and several become one.
export function oneLine({ missing, max }) {
  return z
    .string(missing)
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, missing).max(max, `Use at most ${max} characters.`));
}

// A day such as '2027-01-05' that really exists.
export const realDay = z.iso.date('Choose a day.');

// For searching: takes what was typed as it is, without any special meaning.
export function containing(words) {
  return { $regex: words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
}

// What was typed in ?search=, or '' if there is nothing to use.
export function readSearch(value) {
  // The database cannot search for the null character.
  return typeof value === 'string' ? value.replaceAll('\0', '').trim().slice(0, 100) : '';
}

// How many items to pass over, from ?skip=.
export function readSkip(value) {
  const skip = Number(value);
  return Number.isInteger(skip) && skip > 0 ? Math.min(skip, 1_000_000) : 0;
}

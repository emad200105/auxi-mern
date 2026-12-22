import { z } from 'zod';

export const maxEmailLength = 254;

export function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function isTimeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const email = z.string('Enter your email address.').transform(normalizeEmail);
const password = z.string('Enter your password.');
const longEmail = `Use at most ${maxEmailLength} characters.`;
const longPassword = 'Use at most 128 characters.';

// Control characters, invisible formatting characters, line breaks and lone halves
// of a character pair. The joiners U+200C and U+200D are let through here, as some
// names and emoji need them.
const noHiddenCharacters = /^(?:[\u200C\u200D]|[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}])*$/u;
// A joiner that does not have a visible character on both sides. A variation
// selector may come between the joiner and the character before it.
const strayJoiner =
  /(?<![^\s\p{Default_Ignorable_Code_Point}\u2800]\p{Variation_Selector}?)[\u200C\u200D]|[\u200C\u200D](?![^\s\p{Default_Ignorable_Code_Point}\u2800])/u;
// At least one character that shows. Some, such as the Hangul filler and the empty
// Braille pattern (U+2800), count as letters or symbols but look blank.
const somethingVisible = /[^\s\p{Default_Ignorable_Code_Point}\u2800]/u;

// NFC joins a letter and its accent, so both ways of typing a name are one name.
const tidyName = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ');

const displayName = z
  .string('Choose a display name.')
  // Checked before tidying, which would silently turn some of them into spaces.
  .regex(noHiddenCharacters, 'Remove any line breaks, tabs or invisible characters.')
  .transform(tidyName)
  .pipe(
    z
      .string()
      .min(3, 'Use at least 3 characters.')
      .max(24, 'Use at most 24 characters.')
      .regex(somethingVisible, 'Use at least one letter, number or symbol you can see.')
      .refine((name) => !strayJoiner.test(name), 'Remove any invisible characters.'),
  );

const newPassword = password.min(8, 'Use at least 8 characters.').max(128, longPassword);

export const registerSchema = z.object({
  email: email.pipe(
    z.email('Enter a valid email address.').max(maxEmailLength, longEmail),
  ),
  displayName,
  password: newPassword,
  timeZone: z.string().refine(isTimeZone).catch('UTC'),
});

// Looser than registering: anything that does not match an account is simply wrong.
export const loginSchema = z.object({
  email: email.pipe(
    z.string().min(1, 'Enter your email address.').max(maxEmailLength, longEmail),
  ),
  password: password.min(1, 'Enter your password.').max(128, longPassword),
});

export const settingsSchema = z.object({
  displayName: displayName.optional(),
  // Unlike registering, the person chose it here, so a wrong one is not replaced.
  timeZone: z
    .string('Choose a time zone.')
    .refine(isTimeZone, 'Choose a time zone.')
    .optional(),
});

export const passwordSchema = z.object({
  currentPassword: z
    .string('Enter your current password.')
    .min(1, 'Enter your current password.')
    .max(128, longPassword),
  newPassword,
});

export const deleteAccountSchema = z.object({
  // Tidied like a new name, but not checked: it only has to match the current one.
  displayName: z.string('Type your display name.').transform(tidyName),
  // Not needed for an account without a password.
  password: z.string().max(128, longPassword).optional(),
});

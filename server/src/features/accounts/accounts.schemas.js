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

// Refuses control characters, invisible formatting characters, line breaks and lone
// halves of a character pair. The invisible joiners U+200C and U+200D are allowed, as
// some names and emoji need them. They never make a name different: see toNameKey.
const noHiddenCharacters = /^(?:[\u200C\u200D]|[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}])*$/u;
// At least one character that shows. Some, such as the Hangul filler and the empty
// Braille pattern (U+2800), count as letters or symbols but look blank.
const somethingVisible = /[^\s\p{Default_Ignorable_Code_Point}\u2800]/u;

// NFC joins a letter and its accent, so both ways of typing a name are one name.
const tidyName = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ');

export const displayName = z
  .string('Choose a display name.')
  // Checked before tidying, which would silently turn some of them into spaces.
  .regex(noHiddenCharacters, 'Remove any line breaks, tabs or invisible characters.')
  .transform(tidyName)
  .pipe(
    z
      .string()
      .min(3, 'Use at least 3 characters.')
      .max(24, 'Use at most 24 characters.')
      .regex(somethingVisible, 'Use at least one letter, number or symbol you can see.'),
  );

const newPassword = password.min(8, 'Use at least 8 characters.').max(128, longPassword);

// The browser says it, so nobody could put a wrong one right.
export const timeZoneOrUtc = z.string().refine(isTimeZone).catch('UTC');

export const registerSchema = z.object({
  email: email.pipe(
    z.email('Enter a valid email address.').max(maxEmailLength, longEmail),
  ),
  displayName,
  password: newPassword,
  timeZone: timeZoneOrUtc,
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
  password: password.max(128, longPassword).optional(),
});

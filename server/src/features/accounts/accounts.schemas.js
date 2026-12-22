import { z } from 'zod';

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
const longPassword = 'Use at most 128 characters.';

// Control characters, invisible formatting characters and line breaks.
const onlyVisible = /^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]*$/u;

const displayName = z
  .string('Choose a display name.')
  // Checked before tidying, which would silently turn some of them into spaces.
  .regex(onlyVisible, 'Remove any line breaks, tabs or invisible characters.')
  .transform((name) => name.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(3, 'Use at least 3 characters.').max(24, 'Use at most 24 characters.'));

export const registerSchema = z.object({
  email: email.pipe(
    z.email('Enter a valid email address.').max(254, 'Use at most 254 characters.'),
  ),
  displayName,
  password: password.min(8, 'Use at least 8 characters.').max(128, longPassword),
  timeZone: z.string().refine(isTimeZone).catch('UTC'),
});

// Looser than registering: anything that does not match an account is simply wrong.
export const loginSchema = z.object({
  email: email.pipe(z.string().min(1, 'Enter your email address.')),
  password: password.min(1, 'Enter your password.').max(128, longPassword),
});

import { AppError } from '../../shared/errors.js';
import { normalizeEmail } from '../accounts/accounts.schemas.js';
import { explainTaken, toNameKey } from '../accounts/accounts.service.js';
import { User } from '../accounts/user.model.js';

export const findByGoogle = (person) => User.findOne({ googleId: person.id });

// An account with the same email is never joined by itself: emails are not confirmed when
// registering, so someone could have taken this one to wait for its owner.
export const isEmailTaken = (person) => User.exists({ email: normalizeEmail(person.email) });

export async function registerWithGoogle(person, { displayName, timeZone }) {
  try {
    return await User.create({
      email: normalizeEmail(person.email),
      googleId: person.id,
      displayName,
      displayNameKey: toNameKey(displayName),
      timeZone,
    });
  } catch (error) {
    throw explainTaken(error);
  }
}

export async function connectGoogle(user, person) {
  try {
    await User.updateOne({ _id: user._id }, { googleId: person.id });
  } catch (error) {
    throw explainTaken(error);
  }
}

export async function disconnectGoogle(user) {
  if (!user.passwordHash) {
    throw new AppError(400, 'no_password', 'Google is the only way into this account.');
  }
  await User.updateOne({ _id: user._id }, { $unset: { googleId: 1 } });
}

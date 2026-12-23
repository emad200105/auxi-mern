import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import { AppError } from '../../shared/errors.js';
import { discardPicture, replacePicture } from '../../shared/pictures.js';
import { endSessions } from '../../shared/session.js';
import { tidyUp } from '../../shared/tidyUp.js';
import { User } from './user.model.js';

const duplicateKey = 11000;

// Checked when there is no password to check, so an unknown email takes as long
// to answer as a wrong password.
const dummyHash = await argon2.hash(randomUUID());

// The unique indexes decide what is taken, so two people registering at the same
// moment cannot both get through. Gives the error to throw: any other one unchanged.
export function explainTaken(error) {
  if (error.code !== duplicateKey) return error;
  if (error.keyPattern?.email) {
    const message = 'That email is already registered.';
    return new AppError(409, 'email_taken', message, { email: message });
  }
  if (error.keyPattern?.googleId) {
    return new AppError(409, 'google_taken', 'That Google account belongs to another account.');
  }
  if (error.keyPattern?.displayNameKey) {
    const message = 'That display name is taken.';
    return new AppError(409, 'name_taken', message, { displayName: message });
  }
  return error;
}

// Names that look the same must give the same key: capitals and characters that
// do not show, such as joiners, do not count. Spaces are tidied last, because
// removing a hidden character can leave a spare one behind.
export function toNameKey(displayName) {
  return displayName
    .replace(/[\p{Default_Ignorable_Code_Point}\u2800]/gu, '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export async function register({ email, displayName, password, timeZone }) {
  const passwordHash = await argon2.hash(password);
  try {
    return await User.create({
      email,
      displayName,
      displayNameKey: toNameKey(displayName),
      passwordHash,
      timeZone,
    });
  } catch (error) {
    throw explainTaken(error);
  }
}

export async function checkLogin({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await argon2.verify(user?.passwordHash ?? dummyHash, password);
  if (!user?.passwordHash || !matches) {
    throw new AppError(401, 'wrong_login', 'Email or password is incorrect');
  }
  return user;
}

export async function findUser(userId) {
  if (!mongoose.isObjectIdOrHexString(userId)) return null;
  // The hash is needed to tell the owner whether they have a password.
  const user = await User.findById(userId).select('+passwordHash');
  // A demo that is over may still be there for a while: see demo.service.js.
  return user?.demoEndsAt && user.demoEndsAt <= new Date() ? null : user;
}

export async function updateSettings(user, { displayName, timeZone }) {
  if (!displayName && !timeZone) {
    throw new AppError(400, 'invalid_input', 'There is nothing to change.');
  }
  if (displayName) user.set({ displayName, displayNameKey: toNameKey(displayName) });
  if (timeZone) user.timeZone = timeZone;
  try {
    await user.save();
  } catch (error) {
    throw explainTaken(error);
  }
}

// Gives the account as it is after the change.
export async function changePassword(user, { currentPassword, newPassword }, { mongoClient, live }) {
  if (!user.passwordHash) {
    throw new AppError(400, 'no_password', 'This account has no password.');
  }
  if (!(await argon2.verify(user.passwordHash, currentPassword))) {
    const message = 'That is not your current password.';
    throw new AppError(400, 'wrong_password', message, { currentPassword: message });
  }
  const changed = await User.findOneAndUpdate(
    // Only if the password is still the one checked above. Every hash is different, so
    // of two changes at the same moment only the first finds the account.
    { _id: user._id, passwordHash: user.passwordHash },
    { $set: { passwordHash: await argon2.hash(newPassword) }, $inc: { passwordVersion: 1 } },
    { returnDocument: 'after' },
  );
  // Another change, or deleting the account, came first and ended this login.
  if (!changed) throw new AppError(401, 'not_logged_in', 'Please log in');
  // Any session left behind has the old version, so it is useless anyway.
  await tidyUp(() => endSessions(mongoClient, user._id));
  live.endUser(user._id);
  return changed;
}

export async function setPicture(user, buffer, pictures) {
  try {
    const { picture } = await replacePicture(pictures, buffer, (next) =>
      User.findByIdAndUpdate(user._id, { picture: next }),
    );
    user.picture = picture;
  } catch (error) {
    // The account was deleted meanwhile, so the picture was not saved.
    if (error.code === 'not_found') throw new AppError(401, 'not_logged_in', 'Please log in');
    throw error;
  }
}

export async function removePicture(user, pictures) {
  const previous = await User.findByIdAndUpdate(user._id, { $unset: { picture: 1 } });
  await discardPicture(pictures, previous?.picture);
  user.picture = undefined;
}

// What other features have to remove when an account is deleted. Each gets the user's id
// and { pictures }, the picture store.
const accountCleanups = new Map();

// Registering a name again replaces its cleanup. A cleanup must be safe to run more
// than once: see removeAccount. Returns a function that removes it.
export function onAccountDelete(name, cleanup) {
  accountCleanups.set(name, cleanup);
  return () => accountCleanups.delete(name);
}

export async function deleteAccount(user, { displayName, password }, locals) {
  if (displayName !== user.displayName) {
    const message = 'Type your display name exactly as it is.';
    throw new AppError(400, 'wrong_name', message, { displayName: message });
  }
  if (user.passwordHash && !(password && (await argon2.verify(user.passwordHash, password)))) {
    const message = 'That is not your password.';
    throw new AppError(400, 'wrong_password', message, { password: message });
  }
  await removeAccount(user, locals);
}

export async function removeAccount(user, { mongoClient, pictures, live }) {
  // These come first: if one fails, the account is still there to try again.
  for (const cleanup of accountCleanups.values()) await cleanup(user._id, { pictures });
  // The account as it was when deleted, so a picture uploaded meanwhile goes too.
  const deleted = await User.findOneAndDelete({ _id: user._id });
  // Once more, for what a request that was already running has added since.
  for (const cleanup of accountCleanups.values()) await tidyUp(() => cleanup(user._id, { pictures }));
  // Any session left behind has no account, so it is useless anyway.
  await tidyUp(() => endSessions(mongoClient, user._id));
  live.endUser(user._id);
  await discardPicture(pictures, deleted?.picture);
}

// The only shape in which an account leaves the server.
export function toOwnAccount(user) {
  return {
    id: String(user._id),
    email: user.email ?? null,
    displayName: user.displayName,
    pictureUrl: user.picture?.url ?? null,
    timeZone: user.timeZone,
    points: user.points,
    hasPassword: Boolean(user.passwordHash),
    hasGoogle: Boolean(user.googleId),
    demoEndsAt: user.demoEndsAt,
  };
}

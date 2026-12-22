import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import mongoose from 'mongoose';
import { AppError } from '../../shared/errors.js';
import { User } from './user.model.js';

const duplicateKey = 11000;

// Checked when there is no password to check, so an unknown email takes as long
// to answer as a wrong password.
const dummyHash = await argon2.hash(randomUUID());

// The unique indexes decide what is taken, so two people registering at the same
// moment cannot both get through.
function takenError(error) {
  if (error.keyPattern.email) {
    const message = 'That email is already registered.';
    return new AppError(409, 'email_taken', message, { email: message });
  }
  const message = 'That display name is taken.';
  return new AppError(409, 'name_taken', message, { displayName: message });
}

// Names that look the same must give the same key: capitals and invisible
// characters, such as joiners, do not count.
function toNameKey(displayName) {
  return displayName
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .normalize('NFC')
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
    throw error.code === duplicateKey ? takenError(error) : error;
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
  return User.findById(userId).select('+passwordHash');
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
    throw error.code === duplicateKey ? takenError(error) : error;
  }
}

export async function changePassword(user, { currentPassword, newPassword }) {
  if (!user.passwordHash) {
    throw new AppError(400, 'no_password', 'This account has no password.');
  }
  if (!(await argon2.verify(user.passwordHash, currentPassword))) {
    const message = 'That is not your current password.';
    throw new AppError(400, 'wrong_password', message, { currentPassword: message });
  }
  user.passwordHash = await argon2.hash(newPassword);
  await user.save();
}

// A file left behind does no harm, so failing to delete it is only logged.
async function discardFile(pictures, key) {
  if (!key) return;
  try {
    await pictures.remove(key);
  } catch (error) {
    console.error(error);
  }
}

export async function setPicture(user, buffer, pictures) {
  const picture = await pictures.save(buffer);
  let previous;
  try {
    // Gives the account as it was, so with two uploads at once each removes the
    // file it really replaced.
    previous = await User.findByIdAndUpdate(user._id, { picture });
    // The account was deleted meanwhile, so the picture was not saved.
    if (!previous) throw new AppError(401, 'not_logged_in', 'Please log in');
  } catch (error) {
    await discardFile(pictures, picture.key);
    throw error;
  }
  await discardFile(pictures, previous.picture?.key);
  user.picture = picture;
}

export async function removePicture(user, pictures) {
  const previous = await User.findByIdAndUpdate(user._id, { $unset: { picture: 1 } });
  await discardFile(pictures, previous?.picture?.key);
  user.picture = undefined;
}

// What other features have to remove when an account is deleted.
const accountCleanups = new Map();

// Registering a name again replaces its cleanup. A cleanup must be safe to run
// twice, as deleting is tried again after a failure. Returns a function that
// removes it.
export function onAccountDelete(name, cleanup) {
  accountCleanups.set(name, cleanup);
  return () => accountCleanups.delete(name);
}

export async function deleteAccount(user, { displayName, password }, pictures) {
  if (displayName !== user.displayName) {
    const message = 'Type your display name exactly as it is.';
    throw new AppError(400, 'wrong_name', message, { displayName: message });
  }
  if (user.passwordHash && !(password && (await argon2.verify(user.passwordHash, password)))) {
    const message = 'That is not your password.';
    throw new AppError(400, 'wrong_password', message, { password: message });
  }

  // These come first: if one fails, the account is still there to try again.
  for (const cleanup of accountCleanups.values()) await cleanup(user._id);
  // The account as it was when deleted, so a picture uploaded meanwhile goes too.
  const deleted = await User.findOneAndDelete({ _id: user._id });
  await discardFile(pictures, deleted?.picture?.key);
}

// The only shape in which an account leaves the server.
export function toOwnAccount(user) {
  return {
    id: String(user._id),
    email: user.email,
    displayName: user.displayName,
    pictureUrl: user.picture?.url ?? null,
    timeZone: user.timeZone,
    points: user.points,
    hasPassword: Boolean(user.passwordHash),
  };
}

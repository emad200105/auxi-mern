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

export async function register({ email, displayName, password, timeZone }) {
  const passwordHash = await argon2.hash(password);
  try {
    return await User.create({
      email,
      displayName,
      displayNameKey: displayName.toLowerCase(),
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

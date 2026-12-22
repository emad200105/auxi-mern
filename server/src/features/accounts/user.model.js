import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: String,
  displayName: { type: String, required: true },
  // The lowercased name, so names are unique ignoring capitals.
  displayNameKey: { type: String, required: true },
  // Left out of every query that does not ask for it, so it cannot slip into a reply.
  passwordHash: { type: String, select: false },
  googleId: String,
  picture: { key: String, url: String },
  timeZone: { type: String, default: 'UTC' },
  points: { type: Number, default: 0 },
  space: { type: String, default: 'main' },
  createdAt: { type: Date, default: Date.now },
});

// Only accounts that have an email must have their own: demo users have none.
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);
userSchema.index({ space: 1, displayNameKey: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);

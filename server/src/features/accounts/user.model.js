import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  // Left out when there is none, never null: see the index below.
  email: { type: String, validate: (email) => email !== null },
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

// Sparse, so demo users, who have no email, are not counted as sharing one. Unlike a
// partial index, MongoDB also uses it to look an email up at login.
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ space: 1, displayNameKey: 1 }, { unique: true });

export const User = mongoose.model('User', userSchema);

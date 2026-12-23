import mongoose from 'mongoose';

const fields = {
  // Left out when there is none, never null: see the index below.
  email: { type: String, validate: (email) => email !== null },
  displayName: { type: String, required: true },
  // The lowercased name, so names are unique ignoring capitals.
  displayNameKey: { type: String, required: true },
  // Only loaded by queries that ask for it.
  passwordHash: { type: String, select: false },
  // Goes up with every password change. A session holds the version it was started
  // with, and is refused once the two differ.
  passwordVersion: { type: Number, default: 0 },
  googleId: String,
  picture: { key: String, url: String },
  timeZone: { type: String, default: 'UTC' },
  points: { type: Number, default: 0 },
  space: { type: String, default: 'main' },
  // Only for people in a demo: when it is over and everything in it is deleted.
  demoEndsAt: { type: Date, default: null },
  // One of the made-up people in a demo.
  isDemoContact: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
};

// Used whenever a user is turned into JSON, so a route that sends one by mistake does
// not give these away. Routes should send toOwnAccount(user) instead.
function hidePasswordFields(user, json) {
  delete json.passwordHash;
  delete json.passwordVersion;
  return json;
}

const userSchema = new mongoose.Schema(fields, { toJSON: { transform: hidePasswordFields } });

// Sparse, so demo users, who have no email, are not counted as sharing one. Unlike a
// partial index, MongoDB also uses it to look an email up at login.
userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index({ space: 1, displayNameKey: 1 }, { unique: true });

userSchema.index({ googleId: 1 }, { unique: true, sparse: true });
// Sparse does not help here, as null counts as a value.
userSchema.index({ demoEndsAt: 1 }, { partialFilterExpression: { demoEndsAt: { $type: 'date' } } });

// For the ranking.
userSchema.index({ space: 1, points: -1 });

export const User = mongoose.model('User', userSchema);

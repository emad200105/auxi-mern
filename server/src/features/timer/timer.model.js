import mongoose from 'mongoose';

const timerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  minutes: { type: Number, required: true },
  // While it runs: when it will be over. While it is paused: null.
  endsAt: { type: Date, default: null },
  // While it is paused: what is left, and since when.
  remainingMs: { type: Number, default: null },
  pausedAt: { type: Date, default: null },
});

// One timer for each person.
timerSchema.index({ user: 1 }, { unique: true });

export const FocusTimer = mongoose.model('FocusTimer', timerSchema);

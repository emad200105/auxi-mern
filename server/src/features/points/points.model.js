import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const user = { type: ObjectId, ref: 'User', required: true };

// What has earned points already, so that nothing does so twice.
const eventSchema = new mongoose.Schema({
  user,
  action: { type: String, required: true },
  // What it was for, such as the id of a note.
  source: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});
eventSchema.index({ user: 1, action: 1, source: 1 }, { unique: true });

// How much each action has earned on a day, for the daily limits.
const daySchema = new mongoose.Schema({
  user,
  day: { type: String, required: true },
  action: { type: String, required: true },
  earned: { type: Number, default: 0 },
});
daySchema.index({ user: 1, day: 1, action: 1 }, { unique: true });

export const PointEvent = mongoose.model('PointEvent', eventSchema);
export const PointDay = mongoose.model('PointDay', daySchema);

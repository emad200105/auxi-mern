import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

// See schedule.js for what each part means.
const scheduleFields = {
  ease: { type: Number, default: 2.5 },
  intervalDays: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  dueDay: { type: String, required: true },
  againAt: { type: Date, default: null },
};

const cardSchema = new mongoose.Schema({
  owner: { type: ObjectId, ref: 'User', required: true },
  deck: { type: ObjectId, ref: 'Deck', required: true },
  front: { type: String, required: true },
  back: { type: String, required: true },
  ...scheduleFields,
  // The last rating, as long as it can be undone: its id, and the schedule before it.
  ratingId: { type: String, default: null },
  beforeRating: { type: new mongoose.Schema(scheduleFields, { _id: false }), default: null },
  // Every review, so a card that was never reviewed can be called new.
  reviewCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
});

cardSchema.index({ owner: 1, dueDay: 1 });
cardSchema.index({ deck: 1, createdAt: -1 });

export const Card = mongoose.model('Card', cardSchema);

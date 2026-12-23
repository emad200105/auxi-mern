import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  // '2027-01-05' and '09:30', as the person wrote them: an exam at half past nine stays at
  // half past nine wherever they travel. Without a time it lasts the whole day.
  day: { type: String, required: true },
  time: { type: String, default: null },
  notes: { type: String, default: '' },
  picture: { key: String, url: String },
});

eventSchema.index({ owner: 1, day: 1, time: 1 });

// Not Event, which JavaScript already has.
export const CalendarEvent = mongoose.model('CalendarEvent', eventSchema);

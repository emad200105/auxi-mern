import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  // A day such as '2027-01-05', or null.
  dueDay: { type: String, default: null },
  // Together these two decide the group in the matrix.
  urgent: { type: Boolean, default: false },
  important: { type: Boolean, default: false },
  // Null as long as the task is open.
  doneAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});

taskSchema.index({ owner: 1, doneAt: -1 });

export const Task = mongoose.model('Task', taskSchema);

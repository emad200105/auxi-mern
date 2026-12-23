import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  text: { type: String, default: '' },
  // Whether followers may read it.
  shared: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  // The last change of the title or the text.
  editedAt: { type: Date, default: Date.now },
});

noteSchema.index({ owner: 1, editedAt: -1 });

export const Note = mongoose.model('Note', noteSchema);

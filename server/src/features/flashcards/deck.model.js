import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const deckSchema = new mongoose.Schema({
  owner: { type: ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

deckSchema.index({ owner: 1, createdAt: 1 });

export const Deck = mongoose.model('Deck', deckSchema);

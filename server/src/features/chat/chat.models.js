import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const person = { type: ObjectId, ref: 'User', required: true };

// One for each two people who have written to each other.
const chatSchema = new mongoose.Schema({
  // Both ids in a fixed order, so the same two people always give the same pair.
  pair: { type: String, required: true },
  people: { type: [person], required: true },
  lastMessage: { type: ObjectId, ref: 'Message', required: true },
});
chatSchema.index({ pair: 1 }, { unique: true });
chatSchema.index({ people: 1, lastMessage: -1 });

const messageSchema = new mongoose.Schema({
  pair: { type: String, required: true },
  from: person,
  to: person,
  text: { type: String, default: '' },
  // Chosen by the page that sends it. Sending the same one again adds nothing.
  clientId: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  readAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
});
messageSchema.index({ pair: 1, _id: -1 });
messageSchema.index({ from: 1, clientId: 1 }, { unique: true });
messageSchema.index({ to: 1, readAt: 1 });

export const Chat = mongoose.model('Chat', chatSchema);
export const Message = mongoose.model('Message', messageSchema);

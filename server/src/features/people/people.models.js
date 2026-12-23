import mongoose from 'mongoose';

const person = { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true };

const followSchema = new mongoose.Schema({
  follower: person,
  followed: person,
  createdAt: { type: Date, default: Date.now },
});
followSchema.index({ follower: 1, followed: 1 }, { unique: true });
followSchema.index({ followed: 1 });

const blockSchema = new mongoose.Schema({
  blocker: person,
  blocked: person,
  createdAt: { type: Date, default: Date.now },
});
blockSchema.index({ blocker: 1, blocked: 1 }, { unique: true });
blockSchema.index({ blocked: 1 });

export const Follow = mongoose.model('Follow', followSchema);
export const Block = mongoose.model('Block', blockSchema);

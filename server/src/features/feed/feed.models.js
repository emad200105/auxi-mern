import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

const shared = {
  author: { type: ObjectId, ref: 'User', required: true },
  text: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
  editedAt: { type: Date, default: null },
};

const postSchema = new mongoose.Schema({
  ...shared,
  space: { type: String, required: true },
  picture: { key: String, url: String },
});
// Ids go up with time, so sorting by them gives the newest first.
postSchema.index({ space: 1, _id: -1 });
postSchema.index({ author: 1 });

const commentSchema = new mongoose.Schema({
  ...shared,
  post: { type: ObjectId, ref: 'Post', required: true },
});
commentSchema.index({ post: 1, _id: 1 });
commentSchema.index({ author: 1 });

export const Post = mongoose.model('Post', postSchema);
export const Comment = mongoose.model('Comment', commentSchema);

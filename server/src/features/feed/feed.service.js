import { AppError, found } from '../../shared/errors.js';
import { discardPicture } from '../../shared/pictures.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { hiddenFrom, toPerson } from '../people/people.service.js';
import { awardPoints } from '../points/points.service.js';
import { Comment, Post } from './feed.models.js';

const postsAtOnce = 20;
const commentsAtOnce = 50;

const isBy = (user, item) => item.author._id.equals(user._id);

const toPost = (user, post, commentCount) => ({
  id: String(post._id),
  author: toPerson(post.author),
  text: post.text,
  pictureUrl: post.picture?.url ?? null,
  createdAt: post.createdAt,
  editedAt: post.editedAt,
  commentCount,
  isOwn: isBy(user, post),
});

const toComment = (user, comment, post) => ({
  id: String(comment._id),
  author: toPerson(comment.author),
  text: comment.text,
  createdAt: comment.createdAt,
  editedAt: comment.editedAt,
  isOwn: isBy(user, comment),
  mayDelete: isBy(user, comment) || isBy(user, post),
});

// Someone who is deleting their account can be gone before what they wrote is.
const withAuthor = (items) => items.filter(({ author }) => author);

async function countComments(posts, hidden) {
  const groups = await Comment.aggregate([
    { $match: { post: { $in: posts.map(({ _id }) => _id) }, author: { $nin: hidden } } },
    { $group: { _id: '$post', count: { $sum: 1 } } },
  ]);
  const counts = new Map(groups.map(({ _id, count }) => [String(_id), count]));
  return (post) => counts.get(String(post._id)) ?? 0;
}

// `before` is the id of the last post that was given, so that new posts do not shift the
// next part.
export async function listPosts(user, before) {
  const hidden = await hiddenFrom(user);
  const wanted = Post.find({ space: user.space, author: { $nin: hidden } });
  if (before) wanted.where('_id').lt(before);
  const posts = await wanted.sort({ _id: -1 }).limit(postsAtOnce + 1).populate('author');
  const shown = posts.slice(0, postsAtOnce);
  const countOf = await countComments(shown, hidden);
  return {
    posts: withAuthor(shown).map((post) => toPost(user, post, countOf(post))),
    hasMore: posts.length > postsAtOnce,
  };
}

async function findPost(user, postId) {
  const hidden = await hiddenFrom(user);
  const wanted = { _id: postId, space: user.space, author: { $nin: hidden } };
  const post = found(await Post.findOne(wanted).populate('author'));
  found(post.author);
  return { post, hidden };
}

export async function openPost(user, postId) {
  const { post, hidden } = await findPost(user, postId);
  return toPost(user, post, (await countComments([post], hidden))(post));
}

const emptyPost = () =>
  new AppError(400, 'empty_post', 'Write something or add a picture.', {
    text: 'Write something or add a picture.',
  });

export async function addPost(user, { text }, buffer, pictures) {
  if (!text && !buffer) throw emptyPost();
  const picture = buffer && (await pictures.save(buffer));
  let post;
  try {
    post = await Post.create({ author: user._id, space: user.space, text, picture });
  } catch (error) {
    await discardPicture(pictures, picture);
    throw error;
  }
  const earned = await awardPoints(user, 'post', post._id);
  return { post: toPost(user, await post.populate('author'), 0), earned };
}

export async function changePost(user, postId, { text }) {
  const own = { _id: postId, author: user._id };
  const post = found(await Post.findOne(own));
  if (!text && !post.picture?.url) throw emptyPost();
  found(await Post.findOneAndUpdate(own, { text, editedAt: new Date() }));
  return openPost(user, postId);
}

export async function deletePost(user, postId, pictures) {
  // The post goes first: see addComment.
  const post = found(await Post.findOneAndDelete({ _id: postId, author: user._id }));
  await Comment.deleteMany({ post: post._id });
  await discardPicture(pictures, post.picture);
}

export async function listComments(user, postId, skip) {
  const { post, hidden } = await findPost(user, postId);
  const wanted = { post: post._id, author: { $nin: hidden } };
  const [comments, count] = await Promise.all([
    Comment.find(wanted).sort({ _id: 1 }).skip(skip).limit(commentsAtOnce).populate('author'),
    Comment.countDocuments(wanted),
  ]);
  return { comments: withAuthor(comments).map((comment) => toComment(user, comment, post)), count };
}

export async function addComment(user, postId, { text }) {
  const { post } = await findPost(user, postId);
  const comment = await Comment.create({ post: post._id, author: user._id, text });
  // The post may have been deleted meanwhile, after its comments were.
  if (!(await Post.exists({ _id: post._id }))) {
    await Comment.deleteOne({ _id: comment._id });
    found(null);
  }
  const earned = await awardPoints(user, 'comment', comment._id);
  return { comment: toComment(user, await comment.populate('author'), post), earned };
}

export async function changeComment(user, commentId, { text }) {
  const own = { _id: commentId, author: user._id };
  const changes = { text, editedAt: new Date() };
  const comment = found(await Comment.findOneAndUpdate(own, changes, { returnDocument: 'after' }));
  await comment.populate('author');
  return toComment(user, comment, comment);
}

// The writer may do this, and the one whose post it is under.
export async function deleteComment(user, commentId) {
  const comment = found(await Comment.findOne({ _id: commentId }).populate('post'));
  const mayDelete = isBy(user, comment) || (comment.post && isBy(user, comment.post));
  if (!mayDelete) found(null);
  await Comment.deleteOne({ _id: comment._id });
}

onAccountDelete('feed', async (author, { pictures }) => {
  const posts = await Post.find({ author });
  await Post.deleteMany({ author });
  await Comment.deleteMany({ $or: [{ author }, { post: { $in: posts.map(({ _id }) => _id) } }] });
  for (const { picture } of posts) await discardPicture(pictures, picture);
});

import { AppError, found } from '../../shared/errors.js';
import { containing } from '../../shared/text.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { User } from '../accounts/user.model.js';
import { listSharedNotes, openSharedNote } from '../notes/notes.service.js';
import { Block, Follow } from './people.models.js';

const foundCount = 20;
const rankedCount = 100;

// What anyone may know about a person. Never the email.
export const toPerson = (user) => ({
  id: String(user._id),
  name: user.displayName,
  pictureUrl: user.picture?.url ?? null,
  points: user.points,
  isDemoContact: user.isDemoContact,
});

// The ids of everyone this person must not meet: those they blocked and those who blocked
// them. Every list of people, posts, comments and chats leaves these out.
export async function hiddenFrom(user) {
  const blocks = await Block.find({ $or: [{ blocker: user._id }, { blocked: user._id }] });
  return blocks.map(({ blocker, blocked }) => (blocker.equals(user._id) ? blocked : blocker));
}

async function isHidden(user, other) {
  return Block.exists({
    $or: [
      { blocker: user._id, blocked: other._id },
      { blocker: other._id, blocked: user._id },
    ],
  });
}

// Someone else, as long as this person may meet them. Otherwise they do not seem to exist.
export async function findPerson(user, personId) {
  const person = found(await User.findOne({ _id: personId, space: user.space }));
  if (await isHidden(user, person)) found(null);
  return person;
}

function refuseSelf(user, person, message) {
  if (person._id.equals(user._id)) throw new AppError(400, 'yourself', message);
}

export async function searchPeople(user, search) {
  if (!search) return [];
  const people = await User.find({
    space: user.space,
    displayName: containing(search),
    _id: { $nin: [user._id, ...(await hiddenFrom(user))] },
  })
    .sort({ displayNameKey: 1 })
    .limit(foundCount);
  return people.map(toPerson);
}

const isFollowing = (user, person) => Follow.exists({ follower: user._id, followed: person._id });

export async function openPerson(user, personId) {
  const person = await findPerson(user, personId);
  const [followerCount, followingCount, follows] = await Promise.all([
    Follow.countDocuments({ followed: person._id }),
    Follow.countDocuments({ follower: person._id }),
    isFollowing(user, person),
  ]);
  return {
    ...toPerson(person),
    followerCount,
    followingCount,
    isFollowing: Boolean(follows),
    isSelf: person._id.equals(user._id),
  };
}

export async function followPerson(user, personId) {
  const person = await findPerson(user, personId);
  refuseSelf(user, person, 'You cannot follow yourself.');
  const follow = { follower: user._id, followed: person._id };
  try {
    // A copy, because Mongoose adds to the second one.
    await Follow.updateOne(follow, { ...follow }, { upsert: true });
  } catch (error) {
    // Pressed twice at the same moment, so it is there already.
    if (error.code !== 11000) throw error;
  }
  // They may have blocked each other meanwhile, after their follows were removed.
  if (await isHidden(user, person)) {
    await Follow.deleteOne(follow);
    found(null);
  }
}

export async function unfollowPerson(user, personId) {
  await Follow.deleteOne({ follower: user._id, followed: personId });
}

export async function blockPerson(user, personId) {
  const person = found(await User.findOne({ _id: personId, space: user.space }));
  refuseSelf(user, person, 'You cannot block yourself.');
  const block = { blocker: user._id, blocked: person._id };
  try {
    await Block.updateOne(block, { ...block }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  await Follow.deleteMany({
    $or: [
      { follower: user._id, followed: person._id },
      { follower: person._id, followed: user._id },
    ],
  });
}

export async function unblockPerson(user, personId) {
  await Block.deleteOne({ blocker: user._id, blocked: personId });
}

export async function listBlocked(user) {
  const blocks = await Block.find({ blocker: user._id }).sort({ createdAt: -1 }).populate('blocked');
  // Someone who is deleting their account can be gone before the block is.
  return blocks.filter(({ blocked }) => blocked).map(({ blocked }) => toPerson(blocked));
}

// `of` is 'following' or 'everyone'. Both include the person who asks.
export async function rankPeople(user, of) {
  const wanted = { space: user.space };
  if (of === 'following') {
    const follows = await Follow.find({ follower: user._id });
    wanted._id = { $in: [user._id, ...follows.map(({ followed }) => followed)] };
  } else if (of === 'everyone') {
    wanted._id = { $nin: await hiddenFrom(user) };
  } else {
    throw new AppError(400, 'bad_ranking', 'Choose following or everyone.');
  }

  const [people, betterCount] = await Promise.all([
    User.find(wanted).sort({ points: -1, displayNameKey: 1 }).limit(rankedCount),
    User.countDocuments({ ...wanted, points: { $gt: user.points } }),
  ]);
  return {
    people: people.map((person) => ({
      // The same points get the same place: 1, 2, 2, 4.
      rank: people.findIndex(({ points }) => points === person.points) + 1,
      person: toPerson(person),
      isSelf: person._id.equals(user._id),
    })),
    own: { rank: betterCount + 1, points: user.points },
  };
}

// Only followers read shared notes, and the writer, who sees them as others do.
async function findWriter(user, personId) {
  const person = await findPerson(user, personId);
  if (!person._id.equals(user._id) && !(await isFollowing(user, person))) {
    throw new AppError(403, 'not_following', 'Follow this person to read what they share.');
  }
  return person;
}

export async function listNotesOf(user, personId, skip) {
  return listSharedNotes((await findWriter(user, personId))._id, skip);
}

export async function openNoteOf(user, personId, noteId) {
  return openSharedNote((await findWriter(user, personId))._id, noteId);
}

onAccountDelete('people', async (user) => {
  await Follow.deleteMany({ $or: [{ follower: user }, { followed: user }] });
  await Block.deleteMany({ $or: [{ blocker: user }, { blocked: user }] });
});

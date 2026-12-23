import { AppError, found } from '../../shared/errors.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { findPerson, hiddenFrom, toPerson } from '../people/people.service.js';
import { Chat, Message } from './chat.models.js';

const chatsAtOnce = 200;
const messagesAtOnce = 30;

export const pairOf = (one, other) => [String(one), String(other)].sort().join(':');

const toChatPerson = (person, live) => ({ ...toPerson(person), isOnline: live.isOnline(person._id) });

function toMessage(user, message) {
  const isOwn = message.from.equals(user._id);
  return {
    id: String(message._id),
    text: message.text,
    isOwn,
    isDeleted: message.deletedAt !== null,
    isRead: message.readAt !== null,
    createdAt: message.createdAt,
    // Lets the sending page know its own message again.
    clientId: isOwn ? message.clientId : undefined,
  };
}

const unread = (user) => ({ to: user._id, readAt: null, deletedAt: null });

export async function listChats(user, live) {
  const hidden = await hiddenFrom(user);
  const [chats, counts] = await Promise.all([
    Chat.find({ people: { $eq: user._id, $nin: hidden } })
      .sort({ lastMessage: -1 })
      .limit(chatsAtOnce)
      .populate(['people', 'lastMessage']),
    Message.aggregate([
      { $match: unread(user) },
      { $group: { _id: '$pair', count: { $sum: 1 } } },
    ]),
  ]);
  const unreadCounts = new Map(counts.map(({ _id, count }) => [_id, count]));

  return chats.flatMap(({ pair, people, lastMessage }) => {
    const person = people.find((one) => one && !one._id.equals(user._id));
    // Someone who is deleting their account can be gone before their chats are.
    if (!person || !lastMessage) return [];
    return {
      person: toChatPerson(person, live),
      lastMessage: toMessage(user, lastMessage),
      unreadCount: unreadCounts.get(pair) ?? 0,
    };
  });
}

async function findPartner(user, personId) {
  const person = await findPerson(user, personId);
  if (person._id.equals(user._id)) {
    throw new AppError(400, 'yourself', 'You cannot chat with yourself.');
  }
  return person;
}

// `before` is the id of the oldest message on screen. Newest first.
export async function openChat(user, personId, before, live) {
  const person = await findPartner(user, personId);
  const wanted = Message.find({ pair: pairOf(user._id, person._id) });
  if (before) wanted.where('_id').lt(before);
  const messages = await wanted.sort({ _id: -1 }).limit(messagesAtOnce + 1);
  return {
    person: toChatPerson(person, live),
    messages: messages.slice(0, messagesAtOnce).map((message) => toMessage(user, message)),
    hasMore: messages.length > messagesAtOnce,
  };
}

async function saveMessage(message) {
  try {
    return await Message.create(message);
  } catch (error) {
    if (error.code !== 11000) throw error;
    // Sent before, but the answer never arrived. Only this chat may give it back.
    const { pair, from, clientId } = message;
    return found(await Message.findOne({ pair, from, clientId }));
  }
}

export async function sendMessage(user, personId, { text, clientId }, live) {
  const person = await findPartner(user, personId);
  const pair = pairOf(user._id, person._id);
  const people = [user._id, person._id];
  const message = await saveMessage({ pair, from: user._id, to: person._id, text, clientId });
  try {
    // They may have blocked each other or left meanwhile.
    await findPartner(user, personId);
  } catch (error) {
    await Message.deleteOne({ _id: message._id });
    throw error;
  }
  // The highest id is the newest, whichever of two messages gets here first.
  const update = { $max: { lastMessage: message._id }, $setOnInsert: { people } };
  try {
    await Chat.updateOne({ pair }, update, { upsert: true });
  } catch (error) {
    // Both wrote their first message at the same moment, so the chat is there by now.
    if (error.code !== 11000) throw error;
    await Chat.updateOne({ pair }, update);
  }
  live.tell(people, 'chats');
  return toMessage(user, message);
}

// Everything from this person up to the message `upTo`, the newest one that was on screen.
export async function markRead(user, personId, { upTo }, live) {
  const { modifiedCount } = await Message.updateMany(
    { ...unread(user), from: personId, _id: { $lte: upTo } },
    { readAt: new Date() },
  );
  // For the other pages and devices of the same person.
  if (modifiedCount > 0) live.tell([user._id], 'chats');
}

// Deleted for both. Its place stays, so answers to it still make sense.
export async function deleteMessage(user, messageId, live) {
  const message = found(
    await Message.findOneAndUpdate(
      { _id: messageId, from: user._id },
      { text: '', deletedAt: new Date() },
    ),
  );
  live.tell([message.from, message.to], 'chats');
}

// Tells everyone who has a chat with this person that they came or went.
export async function tellPartners(userId, live) {
  const chats = await Chat.find({ people: userId }).limit(chatsAtOnce);
  const partners = chats.flatMap(({ people }) => people.filter((id) => !id.equals(userId)));
  live.tell(partners, 'chats');
}

onAccountDelete('chat', async (user) => {
  await Message.deleteMany({ $or: [{ from: user }, { to: user }] });
  await Chat.deleteMany({ people: user });
});

import { randomUUID } from 'node:crypto';
import { addDays, dayIn } from '../../shared/days.js';
import { AppError } from '../../shared/errors.js';
import { tidyUp } from '../../shared/tidyUp.js';
import { removeAccount, toNameKey } from '../accounts/accounts.service.js';
import { User } from '../accounts/user.model.js';
import { Chat, Message } from '../chat/chat.models.js';
import { pairOf } from '../chat/chat.service.js';
import { CalendarEvent } from '../events/event.model.js';
import { Comment, Post } from '../feed/feed.models.js';
import { Card } from '../flashcards/card.model.js';
import { Deck } from '../flashcards/deck.model.js';
import { Note } from '../notes/note.model.js';
import { Follow } from '../people/people.models.js';
import { Task } from '../tasks/task.model.js';
import * as data from './demo.data.js';

const hour = 60 * 60 * 1000;
const lasts = 24 * hour;
const lookEvery = hour / 2;
// The free database is small, so there can only be so many at once.
const mostAtOnce = 200;

// Pictures that belong to the website itself. Without a key, nothing tries to delete them.
export const samplePictures = ['lamp', 'mug', 'book', 'pencil'];
const samplePicture = (name) => ({ url: `/demo/${name}.svg` });

// Every demo is a space of its own, with a visitor and a few made-up people. People only
// ever meet others from their own space, so a demo is closed off from real accounts.
export async function openDemo({ timeZone }) {
  const open = await User.countDocuments({ demoEndsAt: { $gt: new Date() }, isDemoContact: false });
  if (open >= mostAtOnce) {
    throw new AppError(503, 'demo_full', 'All demos are in use. Please try again later.');
  }
  const space = `demo-${randomUUID()}`;
  const shared = { space, timeZone, demoEndsAt: new Date(Date.now() + lasts) };
  const person = (displayName, details) =>
    User.create({ ...shared, displayName, displayNameKey: toNameKey(displayName), ...details });

  const visitor = await person('Demo student', { points: data.visitorPoints });
  const contacts = new Map();
  for (const { name, picture, points } of data.contacts) {
    const details = { points, picture: samplePicture(picture), isDemoContact: true };
    contacts.set(name, await person(name, details));
  }
  await Promise.all([
    addOwnThings(visitor),
    addNotesAndFollows(visitor, contacts),
    addPosts(visitor, contacts),
    addChats(visitor, contacts),
  ]);
  return visitor;
}

const ago = (minutes) => new Date(Date.now() - minutes * 60 * 1000);

async function addOwnThings(visitor) {
  const owner = visitor._id;
  const today = dayIn(visitor.timeZone, new Date());
  const day = (days) => (days === undefined ? null : addDays(today, days));

  // One after the other, so they are listed in this order.
  for (const [index, { name, cards }] of data.decks.entries()) {
    const deck = await Deck.create({ owner, name, createdAt: ago(100 - index) });
    await Card.insertMany(
      cards.map(({ front, back, due }) => ({
        owner,
        deck: deck._id,
        front,
        back,
        dueDay: day(due ?? 0),
        ...(due !== undefined && { reviewCount: 2, streak: 2, intervalDays: 3 }),
      })),
    );
  }
  await Note.insertMany(data.notes.map((note) => ({ ...note, owner })));
  await Task.insertMany(
    data.tasks.map(({ due, isDone, ...task }) => ({
      ...task,
      owner,
      dueDay: day(due),
      doneAt: isDone ? ago(600) : null,
    })),
  );
  await CalendarEvent.insertMany(
    data.events.map((event) => ({ ...event, owner, day: day(event.day) })),
  );
}

async function addNotesAndFollows(visitor, contacts) {
  const idOf = (name) => contacts.get(name)._id;
  await Note.insertMany(
    data.contactNotes.map(({ by, ...note }) => ({ ...note, owner: idOf(by), shared: true })),
  );
  await Follow.insertMany([
    ...data.following.map((name) => ({ follower: visitor._id, followed: idOf(name) })),
    ...data.followers.map((name) => ({ follower: idOf(name), followed: visitor._id })),
  ]);
}

async function addPosts(visitor, contacts) {
  const idOf = (name) => (contacts.get(name) ?? visitor)._id;
  for (const { by, text, picture, minutesAgo, comments } of data.posts) {
    const post = await Post.create({
      author: idOf(by),
      space: visitor.space,
      text,
      picture: picture && samplePicture(picture),
      createdAt: ago(minutesAgo),
    });
    await Comment.insertMany(
      comments.map((comment) => ({
        post: post._id,
        author: idOf(comment.by),
        text: comment.text,
        createdAt: ago(comment.minutesAgo),
      })),
    );
  }
}

async function addChats(visitor, contacts) {
  for (const { with: name, messages } of data.chats) {
    const contact = contacts.get(name);
    const people = [visitor._id, contact._id];
    const pair = pairOf(...people);
    const saved = await Message.insertMany(
      messages.map(({ text, minutesAgo, isOwn, isUnread }) => ({
        pair,
        from: isOwn ? visitor._id : contact._id,
        to: isOwn ? contact._id : visitor._id,
        text,
        clientId: randomUUID(),
        createdAt: ago(minutesAgo),
        readAt: isUnread ? null : ago(minutesAgo),
      })),
    );
    await Chat.create({ pair, people, lastMessage: saved.at(-1)._id });
  }
}

export async function chooseSamplePicture(user, name) {
  user.picture = samplePicture(name);
  await user.save();
}

// Everyone in it, with all they have, in the same way as when an account is deleted.
export async function removeDemo(space, locals) {
  // The visitor last: as long as they are there, a failed attempt is found again.
  const people = await User.find({ space }).sort({ isDemoContact: -1 });
  for (const person of people) await removeAccount(person, locals);
}

export async function removeEndedDemos(locals) {
  const spaces = await User.distinct('space', { demoEndsAt: { $lte: new Date() } });
  for (const space of spaces) await tidyUp(() => removeDemo(space, locals));
}

// Now, because a free server may have been asleep, and then from time to time. Returns a
// function that stops it.
export function removeOldDemos(locals) {
  const look = () => tidyUp(() => removeEndedDemos(locals));
  look();
  const timer = setInterval(look, lookEvery);
  return () => clearInterval(timer);
}

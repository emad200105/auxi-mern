import { addDays, dayIn } from '../../shared/days.js';
import { AppError, found } from '../../shared/errors.js';
import { discardPicture, replacePicture } from '../../shared/pictures.js';
import { realDay } from '../../shared/text.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { awardPoints } from '../points/points.service.js';
import { CalendarEvent } from './event.model.js';

const maxEvents = 5000;
const longestRange = 62;
const nextCount = 10;
// Null sorts before any text, so events of a whole day come first.
const inOrder = { day: 1, time: 1, _id: 1 };

const toEvent = (event) => ({
  id: String(event._id),
  title: event.title,
  day: event.day,
  time: event.time,
  notes: event.notes,
  pictureUrl: event.picture?.url ?? null,
});

export async function listEvents(user, { from, to }) {
  const isRange =
    realDay.safeParse(from).success &&
    realDay.safeParse(to).success &&
    to <= addDays(from, longestRange);
  if (!isRange) throw new AppError(400, 'bad_range', 'Ask for at most two months at a time.');
  const events = await CalendarEvent.find({ owner: user._id, day: { $gte: from, $lte: to } });
  return events.toSorted(byDayAndTime).map(toEvent);
}

function byDayAndTime(a, b) {
  return `${a.day} ${a.time ?? ''}`.localeCompare(`${b.day} ${b.time ?? ''}`);
}

export async function listNextEvents(user) {
  const today = dayIn(user.timeZone, new Date());
  const wanted = { owner: user._id, day: { $gte: today } };
  return (await CalendarEvent.find(wanted).sort(inOrder).limit(nextCount)).map(toEvent);
}

export async function addEvent(user, event) {
  if ((await CalendarEvent.countDocuments({ owner: user._id })) >= maxEvents) {
    throw new AppError(400, 'too_many_events', 'You can have up to 5,000 events.');
  }
  const added = await CalendarEvent.create({ ...event, owner: user._id });
  return { event: toEvent(added), earned: await awardPoints(user, 'event', added._id) };
}

export async function changeEvent(user, eventId, event) {
  const owned = { _id: eventId, owner: user._id };
  const changed = await CalendarEvent.findOneAndUpdate(owned, event, { returnDocument: 'after' });
  return toEvent(found(changed));
}

export async function deleteEvent(user, eventId, pictures) {
  const event = found(await CalendarEvent.findOneAndDelete({ _id: eventId, owner: user._id }));
  await discardPicture(pictures, event.picture);
}

export async function setEventPicture(user, eventId, buffer, pictures) {
  const owned = { _id: eventId, owner: user._id };
  found(await CalendarEvent.exists(owned));
  const saved = await replacePicture(pictures, buffer, (picture) =>
    CalendarEvent.findOneAndUpdate(owned, { picture }),
  );
  return toEvent({ ...saved.previous.toObject(), picture: saved.picture });
}

export async function removeEventPicture(user, eventId, pictures) {
  const owned = { _id: eventId, owner: user._id };
  const event = found(await CalendarEvent.findOneAndUpdate(owned, { $unset: { picture: 1 } }));
  await discardPicture(pictures, event.picture);
  return toEvent({ ...event.toObject(), picture: undefined });
}

onAccountDelete('events', async (owner, { pictures }) => {
  const withPicture = await CalendarEvent.find({ owner, 'picture.key': { $exists: true } });
  await CalendarEvent.deleteMany({ owner });
  for (const { picture } of withPicture) await discardPicture(pictures, picture);
});

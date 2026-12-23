import { dayIn } from '../../shared/days.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { User } from '../accounts/user.model.js';
import { PointDay, PointEvent } from './points.model.js';

// What earns points, and the most each can earn in a day. A timer earns its minutes and
// has no limit, because real time limits it.
const actions = {
  timer: { limit: null },
  review: { points: 1, limit: 30 },
  note: { points: 1, limit: 5 },
  event: { points: 3, limit: 9 },
  post: { points: 10, limit: 10 },
  comment: { points: 1, limit: 5 },
};

const isDuplicate = (error) => error.code === 11000;

// Gives { action, points, total, isLast } to be sent along with the answer, or null if
// nothing was earned. `source` says what it is for; the same one never earns twice.
// Trouble here never spoils what the person did, so it is only logged.
export async function awardPoints(user, action, source, points = actions[action].points) {
  try {
    return await award(user, action, String(source), points);
  } catch (error) {
    if (!isDuplicate(error)) console.error(error);
    return null;
  }
}

// Each step can only succeed once or up to its limit in the database itself, so many
// requests at the same moment cannot earn too much.
async function award(user, action, source, points) {
  const { limit } = actions[action];
  // Fails as a duplicate if this has earned before.
  await PointEvent.create({ user: user._id, action, source });

  let isLast = false;
  if (limit) {
    const today = { user: user._id, day: dayIn(user.timeZone, new Date()), action };
    // Once the limit is reached this finds nothing, tries to add a second record for the
    // day, and fails as a duplicate.
    const { earned } = await PointDay.findOneAndUpdate(
      { ...today, earned: { $lte: limit - points } },
      { $inc: { earned: points } },
      { upsert: true, returnDocument: 'after' },
    );
    isLast = earned + points > limit;
  }

  const { points: total } = await User.findByIdAndUpdate(
    user._id,
    { $inc: { points } },
    { returnDocument: 'after' },
  );
  return { action, points, total, isLast };
}

onAccountDelete('points', async (user) => {
  await PointEvent.deleteMany({ user });
  await PointDay.deleteMany({ user });
});

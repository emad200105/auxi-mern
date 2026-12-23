import { AppError } from '../../shared/errors.js';
import { onAccountDelete } from '../accounts/accounts.service.js';
import { awardPoints } from '../points/points.service.js';
import { FocusTimer } from './timer.model.js';

const longestPause = 24 * 60 * 60 * 1000;

// Says how much time is left, not when it ends, because the clock of the person's device
// can be wrong.
function toTimer(timer, now) {
  const isRunning = timer.endsAt !== null;
  return {
    minutes: timer.minutes,
    isRunning,
    remainingMs: isRunning ? timer.endsAt - now : timer.remainingMs,
  };
}

// Gives { timer }. If the timer has ended since the last look, it is credited now, and
// the answer says so with { finished, earned }.
export async function readTimer(user) {
  const now = new Date();
  const timer = await FocusTimer.findOne({ user: user._id });
  if (!timer) return { timer: null };

  if (timer.endsAt && timer.endsAt <= now) {
    // The same timer never earns twice, so two looks at the same moment do no harm.
    const earned = await awardPoints(user, 'timer', timer._id, timer.minutes);
    await FocusTimer.deleteOne({ _id: timer._id });
    return { timer: null, finished: { minutes: timer.minutes }, earned };
  }
  if (timer.pausedAt && now - timer.pausedAt > longestPause) {
    await FocusTimer.deleteOne({ _id: timer._id });
    return { timer: null };
  }
  return { timer: toTimer(timer, now) };
}

export async function startTimer(user, minutes) {
  // Credits one that has ended but was not looked at yet.
  await readTimer(user);
  const endsAt = new Date(Date.now() + minutes * 60 * 1000);
  try {
    const timer = await FocusTimer.create({ user: user._id, minutes, endsAt });
    return { timer: toTimer(timer, new Date()) };
  } catch (error) {
    if (error.code !== 11000) throw error;
    throw new AppError(409, 'timer_running', 'A timer is already running.');
  }
}

// Both do nothing if the timer is in that state already, or has ended. The filter makes
// sure of that when two devices press at the same moment.
export async function pauseTimer(user) {
  const now = new Date();
  const timer = await FocusTimer.findOne({ user: user._id });
  if (timer?.endsAt > now) {
    await FocusTimer.updateOne(
      { _id: timer._id, endsAt: timer.endsAt },
      { endsAt: null, remainingMs: timer.endsAt - now, pausedAt: now },
    );
  }
  return readTimer(user);
}

export async function resumeTimer(user) {
  const timer = await FocusTimer.findOne({ user: user._id });
  if (timer?.pausedAt) {
    await FocusTimer.updateOne(
      { _id: timer._id, pausedAt: timer.pausedAt },
      { endsAt: new Date(Date.now() + timer.remainingMs), remainingMs: null, pausedAt: null },
    );
  }
  return readTimer(user);
}

export async function resetTimer(user) {
  // One that has just ended still counts.
  const state = await readTimer(user);
  if (!state.timer) return state;
  await FocusTimer.deleteOne({ user: user._id });
  return { timer: null };
}

onAccountDelete('timer', (user) => FocusTimer.deleteMany({ user }));

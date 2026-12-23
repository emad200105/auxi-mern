import { addDays } from '../../shared/days.js';

// When a card comes back. This is a simpler version of the SM-2 method.
//
// A schedule holds:
//   ease          how fast the wait grows; lower for cards that are hard to remember
//   intervalDays  how long the card waited before its last review
//   streak        how many reviews went well since the card last started over
//   dueDay        the day it comes back
//   againAt       after Again: the moment it comes back, otherwise null

export const choices = ['again', 'hard', 'good', 'easy'];

export const againMinutes = 10;
const lowestEase = 1.3;
const longestInterval = 365;
const easeChange = { again: -0.2, hard: -0.15, good: 0, easy: 0.15 };

export function newSchedule(today) {
  return { ease: 2.5, intervalDays: 0, streak: 0, dueDay: today, againAt: null };
}

export function isDue({ dueDay, againAt }, { today, now }) {
  return dueDay <= today && (!againAt || againAt <= now);
}

export function nextReview(schedule, choice, { today, now }) {
  const ease = nextEase(schedule.ease, choice);
  if (choice === 'again') {
    const againAt = new Date(now.getTime() + againMinutes * 60 * 1000);
    return { ease, intervalDays: 0, streak: 0, dueDay: today, againAt };
  }
  const intervalDays = nextInterval(schedule, choice);
  return {
    ease,
    intervalDays,
    streak: schedule.streak + 1,
    dueDay: addDays(today, intervalDays),
    againAt: null,
  };
}

function nextEase(ease, choice) {
  // Two decimals, so that adding and subtracting does not collect tiny errors.
  const changed = Math.round((ease + easeChange[choice]) * 100) / 100;
  return Math.max(lowestEase, changed);
}

// Uses the ease from before this review.
function nextInterval({ ease, intervalDays, streak }, choice) {
  if (streak === 0) return choice === 'easy' ? 4 : 1;

  const wait = {
    hard: intervalDays * 1.2,
    good: streak === 1 ? 3 : intervalDays * ease,
    easy: intervalDays * ease * 1.3,
  }[choice];
  // Always at least a day longer than the last time.
  return Math.min(longestInterval, Math.max(intervalDays + 1, Math.round(wait)));
}

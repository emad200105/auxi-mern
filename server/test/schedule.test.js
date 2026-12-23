import { describe, expect, test } from 'vitest';
import { isDue, newSchedule, nextReview } from '../src/features/flashcards/schedule.js';
import { addDays } from '../src/shared/days.js';

const today = '2026-12-23';
const now = new Date('2026-12-23T10:00:00Z');
const at = { today, now };
const start = newSchedule(today);

test('a new card is due today', () => {
  expect(start).toEqual({ ease: 2.5, intervalDays: 0, streak: 0, dueDay: today, againAt: null });
  expect(isDue(start, at)).toBe(true);
});

test.each([
  ['hard', 1, 2.35],
  ['good', 1, 2.5],
  ['easy', 4, 2.65],
])('first review, %s: back in %i days', (choice, days, ease) => {
  const next = nextReview(start, choice, at);

  expect(next).toEqual({
    ease,
    intervalDays: days,
    streak: 1,
    dueDay: addDays(today, days),
    againAt: null,
  });
});

test('again: back in ten minutes, starts over, ease drops', () => {
  const next = nextReview({ ...start, intervalDays: 20, streak: 4 }, 'again', at);

  expect(next).toEqual({
    ease: 2.3,
    intervalDays: 0,
    streak: 0,
    dueDay: today,
    againAt: new Date('2026-12-23T10:10:00Z'),
  });
});

test('after again, the next good starts from one day', () => {
  const missed = nextReview({ ...start, intervalDays: 20, streak: 4 }, 'again', at);

  expect(nextReview(missed, 'good', at)).toMatchObject({ intervalDays: 1, streak: 1, againAt: null });
});

describe('later reviews', () => {
  test.each([
    [1, 1, 'good', 3],
    // After Easy the first time, 3 days would be sooner than before.
    [4, 1, 'good', 5],
    [3, 2, 'good', 8],
    [10, 3, 'good', 25],
    [10, 3, 'hard', 12],
    [1, 1, 'hard', 2],
    [10, 3, 'easy', 33],
    [1, 1, 'easy', 3],
    [300, 9, 'good', 365],
    [365, 9, 'hard', 365],
  ])('%i days, %i done, %s: next in %i days', (intervalDays, streak, choice, expected) => {
    const next = nextReview({ ...start, intervalDays, streak }, choice, at);

    expect(next).toMatchObject({
      intervalDays: expected,
      streak: streak + 1,
      dueDay: addDays(today, expected),
    });
  });

  test('good grows by at least a day, even at the lowest ease', () => {
    const next = nextReview({ ...start, ease: 1.3, intervalDays: 1, streak: 2 }, 'good', at);

    expect(next.intervalDays).toBe(2);
  });

  test('counts from the day of the review, not from the day it was due', () => {
    const late = { ...start, intervalDays: 3, streak: 2, dueDay: '2026-12-01' };

    expect(nextReview(late, 'good', at).dueDay).toBe('2026-12-31');
  });
});

test.each(['again', 'hard'])('ease never goes below 1.3 with %s', (choice) => {
  expect(nextReview({ ...start, ease: 1.35 }, choice, at).ease).toBe(1.3);
});

test('ease does not collect rounding errors', () => {
  let schedule = start;
  for (let i = 0; i < 10; i++) schedule = nextReview(schedule, 'easy', at);

  expect(schedule.ease).toBe(4);
});

describe('isDue', () => {
  test('from the due day on', () => {
    const later = { ...start, dueDay: '2026-12-24' };

    expect(isDue(later, at)).toBe(false);
    expect(isDue(later, { ...at, today: '2026-12-24' })).toBe(true);
    expect(isDue(later, { ...at, today: '2026-12-30' })).toBe(true);
  });

  test('a missed card waits its ten minutes, also past midnight', () => {
    const missed = nextReview(start, 'again', at);

    expect(isDue(missed, { today, now: new Date('2026-12-23T10:09:59Z') })).toBe(false);
    expect(isDue(missed, { today, now: new Date('2026-12-23T10:10:00Z') })).toBe(true);
    expect(isDue(missed, { today: '2026-12-24', now: new Date('2026-12-23T10:05:00Z') })).toBe(false);
  });
});

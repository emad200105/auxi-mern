import { expect, test } from 'vitest';
import { addDays, dayIn } from '../src/shared/days.js';

test('dayIn follows the time zone', () => {
  const date = new Date('2026-12-23T20:00:00Z');

  expect(dayIn('Asia/Dhaka', date)).toBe('2026-12-24');
  expect(dayIn('America/Los_Angeles', date)).toBe('2026-12-23');
  expect(dayIn('UTC', date)).toBe('2026-12-23');
});

test.each([
  ['2026-12-31', 1, '2027-01-01'],
  ['2028-02-28', 1, '2028-02-29'],
  // The clocks change in Europe on March 28.
  ['2027-03-27', 2, '2027-03-29'],
  ['2026-12-23', 0, '2026-12-23'],
  ['2026-12-23', 365, '2027-12-23'],
])('addDays: %s plus %i is %s', (day, count, expected) => {
  expect(addDays(day, count)).toBe(expected);
});

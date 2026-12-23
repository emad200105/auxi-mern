import { expect, test } from 'vitest';
import { addMonths, longDayText, weeksOf } from './days.js';

test('the weeks of a month start on Monday and hold whole weeks', () => {
  const weeks = weeksOf('2027-01');
  expect(weeks[0]).toEqual([
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-03',
  ]);
  expect(weeks.at(-1).at(-1)).toBe('2027-01-31');
  // February 2027 starts on a Monday and has exactly four weeks.
  expect(weeksOf('2027-02')).toHaveLength(4);
  expect(weeksOf('2026-08')).toHaveLength(6);
});

test('months cross years, and days have names', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2027-01', -1)).toBe('2026-12');
  expect(longDayText('2027-01-05')).toBe('Tuesday, January 5');
});

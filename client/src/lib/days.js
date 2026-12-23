// The server writes a day as a text such as '2026-12-23', so days can be compared.

// The day it is now in this time zone.
export function todayIn(timeZone) {
  // Sweden writes dates as year-month-day, which is the shape we want.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
}

// 'Mar 5', or 'Mar 5, 2099' in another year.
export function dayText(day) {
  const sameYear = day.slice(0, 4) === String(new Date().getFullYear());
  // A day has no time zone, so it is read and written in the same one.
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
    timeZone: 'UTC',
  });
}

// Counted in UTC, where every day has 24 hours.
const toDate = (day) => new Date(`${day}T00:00:00Z`);

export function addDays(day, count) {
  const date = toDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

const inWords = (day, options) =>
  toDate(day).toLocaleDateString('en', { ...options, timeZone: 'UTC' });

// 'Tuesday, January 5'
export const longDayText = (day) =>
  inWords(day, { weekday: 'long', month: 'long', day: 'numeric' });

// A month is a text such as '2027-01'.
export const monthOf = (day) => day.slice(0, 7);
export const monthText = (month) => inWords(`${month}-01`, { month: 'long', year: 'numeric' });

export function addMonths(month, count) {
  const date = toDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

// The weeks that show a month, each a list of seven days from Monday to Sunday. The first
// and last week can hold days of the months next to it.
export function weeksOf(month) {
  const first = `${month}-01`;
  const daysSinceMonday = (toDate(first).getUTCDay() + 6) % 7;
  const weeks = [];
  for (let day = addDays(first, -daysSinceMonday); monthOf(day) <= month; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => addDays(day, index)));
  }
  return weeks;
}

// When something was written: '10:05' if it was today, otherwise 'Dec 23'. For this the
// device's own time zone is right.
export function momentText(iso) {
  const moment = new Date(iso);
  const now = new Date();
  if (moment.toDateString() === now.toDateString()) {
    return moment.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  }
  const year = moment.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return moment.toLocaleDateString('en', { month: 'short', day: 'numeric', year });
}

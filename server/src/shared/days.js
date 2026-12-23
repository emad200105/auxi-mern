// A day is a text such as '2026-12-23'. It has no hours and no time zone, so days can
// be compared and counted without surprises.

// The day it is at that moment for someone in this time zone.
export function dayIn(timeZone, date) {
  // Sweden writes dates as year-month-day, which is the shape we want.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(date);
}

export function addDays(day, count) {
  // Counted in UTC, where every day has 24 hours.
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

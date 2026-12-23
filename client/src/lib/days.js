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

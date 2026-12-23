// Proverbs, which belong to nobody.
export const quotes = [
  'Little by little, a little becomes a lot.',
  'A journey of a thousand miles begins with a single step.',
  'Practice makes perfect.',
  'Constant dripping wears away the stone.',
  'Better to ask twice than to lose your way once.',
  'Well begun is half done.',
  'Rome was not built in a day.',
  'Fall seven times, stand up eight.',
  'Many hands make light work.',
  'Slow and steady wins the race.',
  'What is learned young is carved in stone.',
  'The best time to plant a tree was twenty years ago. The second best time is now.',
  'Where there is a will, there is a way.',
  'A smooth sea never made a skilled sailor.',
  'Step by step, one climbs the mountain.',
  'Look before you leap.',
  'No one is born wise.',
  'Many a small thing makes a great one.',
  'Haste makes waste.',
  'Drop by drop, the jar fills.',
];

// The same one all day, and the next one tomorrow. `day` is a day such as '2027-01-05'.
export function quoteOf(day) {
  const dayNumber = Date.parse(day) / (24 * 60 * 60 * 1000);
  return quotes[dayNumber % quotes.length];
}

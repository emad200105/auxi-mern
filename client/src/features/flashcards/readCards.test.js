import { describe, expect, test } from 'vitest';
import { readCards } from './readCards.js';

const read = (text, existing = []) => readCards(text, existing);

test.each([
  ['409 | Conflict', '409', 'Conflict'],
  ['  409   |   Conflict  ', '409', 'Conflict'],
  ['409\tConflict', '409', 'Conflict'],
  // A Tab wins, because it is what a spreadsheet puts between columns.
  ['a | b\tc', 'a | b', 'c'],
  ['409\tConflict\t\t', '409', 'Conflict'],
  ['"Yes" | "No"', '"Yes"', '"No"'],
  ['5" pipe | 13 cm', '5" pipe', '13 cm'],
  ['a || b | Either one', 'a || b', 'Either one'],
  ['a | b | c', 'a', 'b | c'],
])('reads %j', (line, front, back) => {
  expect(read(line)).toEqual({ cards: [{ front, back }], skippedCount: 0, problems: [] });
});

test.each(['a | 1\n\n   \nb | 2\n', '\r\na | 1\r\nb | 2\r\n', 'a | 1\rb | 2'])(
  'reads one card per line and skips empty ones: %j',
  (text) => {
    const { cards, problems } = read(text);

    expect(cards.map(({ front }) => front)).toEqual(['a', 'b']);
    expect(problems).toEqual([]);
  },
);

test('nothing typed is not a problem', () => {
  expect(read(' \n ')).toEqual({ cards: [], skippedCount: 0, problems: [] });
});

describe('problems', () => {
  test.each([
    ['409 Conflict', 'Put " | " or a Tab between the front and the back.'],
    ['409|Conflict', 'Put " | " or a Tab between the front and the back.'],
    ['\tConflict', 'The front is empty.'],
    ['409\t ', 'The back is empty.'],
    ['a\tb\tc', 'There are more than two columns.'],
    ['"first line', 'A line break inside a cell does not work here. Use the normal form for this card.'],
    ['a\t"first line', 'A line break inside a cell does not work here. Use the normal form for this card.'],
    [`${'a'.repeat(1001)} | b`, 'The front is longer than 1,000 characters.'],
    [`a | ${'b'.repeat(1001)}`, 'The back is longer than 1,000 characters.'],
  ])('%j', (line, message) => {
    // The empty line still counts, so the number matches what the person sees.
    const { cards, problems } = read(`a | 1\n\n${line}`);

    expect(problems).toEqual([{ line: 3, message }]);
    expect(cards).toHaveLength(1);
  });

  test('too many cards or characters at a time', () => {
    const lines = (count, back) => Array.from({ length: count }, (_, id) => `${id} | ${back}`).join('\n');

    expect(read(lines(100, 'a')).problems).toEqual([]);
    expect(read(lines(101, 'a')).problems).toEqual([
      { message: 'Add at most 100 cards at a time. These are 101.' },
    ]);
    expect(read(lines(21, 'a'.repeat(1000))).problems).toEqual([
      { message: 'Add at most 20,000 characters at a time.' },
    ]);
  });
});

test('skips what is already in the deck, or twice in the text', () => {
  const existing = [{ id: 'c1', front: '409', back: 'Conflict' }];

  const { cards, skippedCount } = read('409 | Conflict\n404 | Not found\n404 | Not found\n409 | Other', existing);

  expect(cards).toEqual([
    { front: '404', back: 'Not found' },
    { front: '409', back: 'Other' },
  ]);
  expect(skippedCount).toBe(2);
});

test('spaces around a saved card do not make it another card', () => {
  expect(read('409 | Conflict', [{ front: '  409', back: 'Conflict' }]).skippedCount).toBe(1);
});

import { expect, test } from 'vitest';
import { quoteOf, quotes } from './quotes.js';

test('the quote stays for a day and then changes', () => {
  expect(quotes).toContain(quoteOf('2027-01-05'));
  expect(quoteOf('2027-01-06')).not.toBe(quoteOf('2027-01-05'));
  expect(new Set(quotes).size).toBe(quotes.length);
});

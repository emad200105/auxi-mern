import { expect, test } from 'vitest';
import { returnAddress } from './returnAddress.js';

test.each(['/', '/settings', '/settings?tab=1#password'])('keeps %s', (address) => {
  expect(returnAddress(address)).toBe(address);
});

test.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'javascript:alert(1)', '', undefined])(
  'ignores %s',
  (address) => {
    expect(returnAddress(address)).toBe('/');
  },
);

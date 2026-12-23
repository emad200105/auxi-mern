import { act } from '@testing-library/react';
import { vi } from 'vitest';

// Stands in for src/lib/socket.js in every test: see setup.js. `fakeSocket.current` is the
// connection that was opened last, and `hear` lets something arrive on it.
export const fakeSocket = { current: null };

export function openSocket() {
  const listeners = {};
  fakeSocket.current = {
    active: true,
    connect: vi.fn(),
    disconnect: vi.fn(),
    on: (name, listener) => (listeners[name] = listener),
    hear: (name, value) => act(async () => listeners[name](value)),
  };
  return fakeSocket.current;
}

import { io } from 'socket.io-client';

// In a file of its own, so that the tests can put a pretend one in its place.
export function openSocket() {
  return io({ transports: ['websocket'] });
}

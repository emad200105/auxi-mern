import { createServer } from 'node:http';
import { io } from 'socket.io-client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createLive } from '../src/shared/live.js';

const appOrigin = 'http://localhost:5173';
let http;
let live;
let changes;
const sockets = [];

beforeEach(async () => {
  changes = [];
  const sessions = (req, res, next) => {
    req.session = { userId: 'u1' };
    req.sessionID = 's1';
    next();
  };
  const findUser = async (id) => ({ _id: id });
  live = createLive({ config: { appOrigin }, sessions, findUser, leaveAfterMs: 60 });
  live.onPresence(async (userId) => changes.push([userId, live.isOnline(userId)]));
  http = createServer();
  live.attach(http);
  await new Promise((resolve) => http.listen(0, '127.0.0.1', resolve));
});
afterEach(async () => {
  sockets.splice(0).forEach((socket) => socket.disconnect());
  live.stop();
  await new Promise((resolve) => http.close(resolve));
});

async function connect() {
  const socket = io(`http://127.0.0.1:${http.address().port}`, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    extraHeaders: { Origin: appOrigin },
  });
  sockets.push(socket);
  await new Promise((resolve) => socket.on('connect', resolve));
  return socket;
}

test('coming and going are told once, however many pages are open', async () => {
  const [first, second] = [await connect(), await connect()];
  await vi.waitFor(() => expect(changes).toEqual([['u1', true]]));
  first.disconnect();
  second.disconnect();
  await vi.waitFor(() => expect(changes).toEqual([['u1', true], ['u1', false]]));
  expect(live.isOnline('u1')).toBe(false);
});

test('loading a page again does not look like leaving', async () => {
  const first = await connect();
  first.disconnect();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(live.isOnline('u1')).toBe(true);
  await connect();
  await new Promise((resolve) => setTimeout(resolve, 100));
  expect(changes).toEqual([['u1', true]]);
});

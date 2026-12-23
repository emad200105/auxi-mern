import { Server } from 'socket.io';
import { isCurrentLogin } from './requireUser.js';

// A page that is loaded again is gone for a moment. That should not look like leaving.
const offlineAfterMs = 5000;

const userRoom = (userId) => `user:${userId}`;
const sessionRoom = (sessionId) => `session:${sessionId}`;

// Tells open pages at once that something has changed. It only says what kind of thing, and
// the page then asks for it in the usual way. So all rules about who may see what stay in
// one place, and a page that missed something while offline only has to ask again.
export function createLive({ config, sessions, findUser, leaveAfterMs = offlineAfterMs }) {
  let io = null;
  let whenPresenceChanges = async () => {};
  const leaving = new Map();

  const isOnline = (userId) =>
    leaving.has(String(userId)) || Boolean(io?.sockets.adapter.rooms.has(userRoom(userId)));

  // Nobody waits for this, so trouble is only logged.
  const presenceChanged = (userId) => whenPresenceChanges(userId).catch(console.error);

  async function checkLogin(socket, next) {
    try {
      const { session } = socket.request;
      const user = session.userId && (await findUser(session.userId));
      if (!isCurrentLogin(session, user)) return next(new Error('not_logged_in'));
      socket.data.userId = String(user._id);
      socket.data.sessionId = socket.request.sessionID;
      next();
    } catch (error) {
      console.error(error);
      next(new Error('server_error'));
    }
  }

  function welcome(socket) {
    const { userId, sessionId } = socket.data;
    const wasOnline = isOnline(userId);
    clearTimeout(leaving.get(userId));
    leaving.delete(userId);
    socket.join([userRoom(userId), sessionRoom(sessionId)]);
    if (!wasOnline) presenceChanged(userId);

    socket.on('disconnect', () => {
      // Another page or device is still open.
      if (isOnline(userId)) return;
      const timer = setTimeout(() => {
        leaving.delete(userId);
        presenceChanged(userId);
      }, leaveAfterMs);
      leaving.set(userId, timer);
    });
  }

  return {
    attach(httpServer) {
      io = new Server(httpServer, {
        serveClient: false,
        // Browsers always name the sending site for this kind of connection, so another
        // site cannot open one with a visitor's login cookie.
        transports: ['websocket'],
        allowRequest: (req, callback) => callback(null, req.headers.origin === config.appOrigin),
        // Pages only listen, apart from small signs of life.
        maxHttpBufferSize: 10_000,
      });
      io.engine.use(sessions);
      io.use(checkLogin);
      io.on('connection', welcome);
    },

    // `kind` is what has changed, such as 'chats'. Does nothing for people who are away.
    tell(userIds, kind) {
      if (userIds.length > 0) io?.to(userIds.map(userRoom)).emit('changed', kind);
    },

    isOnline,

    // `callback(userId)` runs whenever someone has come or gone.
    onPresence(callback) {
      whenPresenceChanges = callback;
    },

    endSession(sessionId) {
      io?.in(sessionRoom(sessionId)).disconnectSockets(true);
    },
    endUser(userId) {
      io?.in(userRoom(userId)).disconnectSockets(true);
    },

    // Open connections would keep the server from stopping.
    stop() {
      for (const timer of leaving.values()) clearTimeout(timer);
      leaving.clear();
      whenPresenceChanges = async () => {};
      io?.disconnectSockets(true);
    },
  };
}

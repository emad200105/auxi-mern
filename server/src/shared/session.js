import { promisify } from 'node:util';
import { MongoStore } from 'connect-mongo';
import session from 'express-session';

const cookieName = 'auxi.sid';
const collectionName = 'sessions';
const thirtyDays = 30 * 24 * 60 * 60 * 1000;

function createStore(mongoClient) {
  const store = MongoStore.create({
    client: mongoClient,
    collectionName,
    // Stored as objects, so a user's sessions can be found by userId.
    stringify: false,
  });
  // Another request can end the session while this one is running. There is then
  // nothing left to renew, but the store calls that an error.
  const touch = store.touch.bind(store);
  store.touch = (sid, data, callback) => {
    touch(sid, data, (error) => {
      callback(error?.message === 'Unable to find the session to touch' ? null : error);
    });
  };
  return store;
}

export function sessionMiddleware({ config, mongoClient }) {
  return session({
    name: cookieName,
    secret: config.sessionSecret,
    // Visitors who never log in get no session and no cookie.
    saveUninitialized: false,
    resave: false,
    // Each visit starts the 30 days again.
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.secureCookies,
      maxAge: thirtyDays,
    },
    store: createStore(mongoClient),
  });
}

export async function logIn(req, userId) {
  // A new session id, so an id planted before login is worthless.
  await promisify(req.session.regenerate).call(req.session);
  req.session.userId = String(userId);
}

export async function logOut(req, res) {
  // A browser only drops the cookie if these match the ones it was set with.
  const { path, httpOnly, sameSite, secure } = req.session.cookie;
  await promisify(req.session.destroy).call(req.session);
  res.clearCookie(cookieName, { path, httpOnly, sameSite, secure });
}

// Logs the user out everywhere.
export async function endSessions(mongoClient, userId) {
  await mongoClient
    .db()
    .collection(collectionName)
    .deleteMany({ 'session.userId': String(userId) });
}

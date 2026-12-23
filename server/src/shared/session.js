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
    // An answer must not carry the cookie by itself: a slow request can outlive its
    // session, and would then replace the cookie of a newer login. See renewLogin.
    rolling: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.secureCookies,
      maxAge: thirtyDays,
    },
    store: createStore(mongoClient),
  });
}

// `user` must be the account as it was when the password was checked, so that a login
// with an old password also has the old version, which requireUser refuses.
export async function logIn(req, user) {
  // A new session id, so an id planted before login is worthless.
  await promisify(req.session.regenerate).call(req.session);
  // Nothing else is ever written to a session. Changing one later could bring it back
  // after it was ended, because saving also creates what is missing.
  req.session.userId = String(user._id);
  req.session.passwordVersion = user.passwordVersion;
}

// The browser only replaces or drops the cookie if these match the ones it was set with.
function cookieOptions(req) {
  const { path, httpOnly, sameSite, secure } = req.session.cookie;
  return { path, httpOnly, sameSite, secure };
}

// Starts the 30 days of the browser's cookie again. (Every request already does so for
// the session in the database.) Call it right before answering.
export async function renewLogin(req, res) {
  // The session may have ended while this request was running.
  const stored = await promisify(req.sessionStore.get).call(req.sessionStore, req.sessionID);
  if (!stored) return;
  // Express signs the cookie with this, in the same way as express-session.
  req.secret = req.app.locals.config.sessionSecret;
  res.cookie(cookieName, req.sessionID, {
    ...cookieOptions(req),
    maxAge: thirtyDays,
    signed: true,
  });
}

// Ends the session of this request only.
export async function endSession(req) {
  await promisify(req.session.destroy).call(req.session);
  req.app.locals.live.endSession(req.sessionID);
}

export async function logOut(req, res) {
  const options = cookieOptions(req);
  await endSession(req);
  res.clearCookie(cookieName, options);
}

// Logs the user out everywhere.
export async function endSessions(mongoClient, userId) {
  await mongoClient
    .db()
    .collection(collectionName)
    .deleteMany({ 'session.userId': String(userId) });
}

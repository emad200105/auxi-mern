import { AppError } from './errors.js';
import { endSession } from './session.js';

// `user` is the account that the session names, if it still exists.
export function isCurrentLogin(session, user) {
  // Accounts and sessions saved before there were password versions have none.
  return Boolean(user) && (user.passwordVersion ?? 0) === (session.passwordVersion ?? 0);
}

export async function requireUser(req, res, next) {
  const { userId } = req.session;
  const user = userId && (await req.app.locals.findUser(userId));
  if (!isCurrentLogin(req.session, user)) {
    // The account was deleted, or its password changed after this login. The cookie is
    // left alone: by now the browser may hold the one of a newer login.
    if (userId) await endSession(req);
    throw new AppError(401, 'not_logged_in', 'Please log in');
  }
  req.user = user;
  next();
}

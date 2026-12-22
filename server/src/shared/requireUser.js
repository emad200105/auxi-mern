import { AppError } from './errors.js';
import { endSession } from './session.js';

export async function requireUser(req, res, next) {
  const { userId } = req.session;
  const user = userId && (await req.app.locals.findUser(userId));
  // Accounts and sessions saved before there were password versions have none.
  const isCurrent = user && (user.passwordVersion ?? 0) === (req.session.passwordVersion ?? 0);
  if (!isCurrent) {
    // The account was deleted, or its password changed after this login. The cookie is
    // left alone: by now the browser may hold the one of a newer login.
    if (userId) await endSession(req);
    throw new AppError(401, 'not_logged_in', 'Please log in');
  }
  req.user = user;
  next();
}

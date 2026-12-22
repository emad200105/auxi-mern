import { AppError } from './errors.js';
import { logOut } from './session.js';

export async function requireUser(req, res, next) {
  const { userId } = req.session;
  const user = userId && (await req.app.locals.findUser(userId));
  if (!user) {
    // The account may have been deleted on another device.
    if (userId) await logOut(req, res);
    throw new AppError(401, 'not_logged_in', 'Please log in');
  }
  req.user = user;
  next();
}

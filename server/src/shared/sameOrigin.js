import { AppError } from './errors.js';

const readOnlyMethods = ['GET', 'HEAD', 'OPTIONS'];

// Browsers name the sending site in Origin, so another site cannot make changes
// using a visitor's login cookie.
export function sameOrigin(config) {
  return (req, res, next) => {
    if (readOnlyMethods.includes(req.method) || req.get('origin') === config.appOrigin) {
      return next();
    }
    next(new AppError(403, 'wrong_origin', 'This request came from another site'));
  };
}

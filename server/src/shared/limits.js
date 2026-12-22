import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from './errors.js';

// Attempts are counted per address. `key(req)`, if given, counts each of its
// values separately for that address.
export function attemptLimit({ windowMs, max, key }) {
  return rateLimit({
    windowMs,
    limit: max,
    // ipKeyGenerator groups IPv6 addresses, as one visitor can use many of them.
    keyGenerator: key && ((req) => `${ipKeyGenerator(req.ip)} ${key(req)}`),
    skip: (req) => !req.app.locals.config.attemptLimits,
    handler: (req, res, next) => {
      next(new AppError(429, 'too_many_attempts', 'Too many attempts. Please try again later.'));
    },
  });
}

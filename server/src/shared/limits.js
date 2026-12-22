import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { AppError } from './errors.js';

// Attempts are counted per address. `key(req)`, if given, counts each of its
// values separately for that address.
export function attemptLimit({ windowMs, max, key }) {
  // ipKeyGenerator groups IPv6 addresses, as one visitor can use many of them.
  return limit(windowMs, max, key && ((req) => `${ipKeyGenerator(req.ip)} ${key(req)}`));
}

// For logged-in routes: stops one account from any address, and one address using
// any account.
export function accountAndAddressLimits({ windowMs, max }) {
  return [
    attemptLimit({ windowMs, max }),
    limit(windowMs, max, (req) => String(req.user._id)),
  ];
}

function limit(windowMs, max, keyGenerator) {
  return rateLimit({
    windowMs,
    limit: max,
    // Without one, the address is used.
    keyGenerator,
    skip: (req) => !req.app.locals.config.attemptLimits,
    handler: (req, res, next) => {
      next(new AppError(429, 'too_many_attempts', 'Too many attempts. Please try again later.'));
    },
  });
}

import { createHmac, timingSafeEqual } from 'node:crypto';

// A small cookie for something that takes a few steps before there is a login, such as
// signing in with Google. The person could read what is in it but not change it, and
// scripts cannot see it. `path` limits which addresses it is sent to.
export function createSignedCookie({ name, path, minutes, config }) {
  const options = { path, httpOnly: true, sameSite: 'lax', secure: config.secureCookies };
  // The name is signed as well, so one cookie can never be used as another.
  const sign = (text) =>
    createHmac('sha256', config.sessionSecret).update(`${name} ${text}`).digest('base64url');

  return {
    set(res, value) {
      const maxAge = minutes * 60 * 1000;
      const content = JSON.stringify({ value, endsAt: Date.now() + maxAge });
      const text = Buffer.from(content).toString('base64url');
      res.cookie(name, `${text}.${sign(text)}`, { ...options, maxAge });
    },

    // Gives the value, or null if there is none, it was changed or it is too old.
    read(req) {
      const start = `${name}=`;
      const cookies = (req.headers.cookie ?? '').split(';').map((cookie) => cookie.trim());
      const found = cookies.find((cookie) => cookie.startsWith(start));
      const [text, signature] = (found?.slice(start.length) ?? '').split('.');
      if (!text || !signature) return null;
      const [given, expected] = [Buffer.from(signature), Buffer.from(sign(text))];
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      const { value, endsAt } = JSON.parse(Buffer.from(text, 'base64url'));
      return endsAt > Date.now() ? value : null;
    },

    clear(res) {
      res.clearCookie(name, options);
    },
  };
}

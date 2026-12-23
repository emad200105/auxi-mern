import { vi } from 'vitest';

export const sam = {
  id: '1',
  email: 'sam@example.com',
  displayName: 'Sam',
  pictureUrl: null,
  timeZone: 'Asia/Dhaka',
  points: 0,
  hasPassword: true,
};

export const offline = 'offline';

export function reply(status, body) {
  return { status, body };
}

export function failure(status, code, message, fields) {
  return reply(status, { error: { code, message, fields } });
}

export const notLoggedIn = failure(401, 'not_logged_in', 'Please log in');

// Stands in for the server. `answers` maps 'GET /api/account' to a reply, to
// `offline`, or to a function that receives the sent body and gives one of those.
// The answers can be changed during a test.
export function fakeServer(ownAnswers) {
  // What Home asks for, so that tests about something else need not know.
  const answers = {
    'GET /api/decks': reply(200, { decks: [] }),
    'GET /api/reviews': reply(200, { cards: [], dueCount: 0, againInSeconds: null }),
    'GET /api/tasks': reply(200, { tasks: [] }),
    'GET /api/events/next': reply(200, { events: [] }),
    'GET /api/timer': reply(200, { timer: null }),
    ...ownAnswers,
  };
  const requests = [];

  globalThis.fetch = vi.fn(async (path, { method = 'GET', body } = {}) => {
    const sent = typeof body === 'string' ? JSON.parse(body) : body;
    // The frame around every page looks at the timer, which no test wants to count.
    if (path !== '/api/timer' || method !== 'GET') requests.push({ method, path, body: sent });
    const answer = answers[`${method} ${path}`];
    if (!answer) throw new Error(`No answer for ${method} ${path}`);
    const result = await (typeof answer === 'function' ? answer(sent) : answer);
    if (result === offline) throw new TypeError('Failed to fetch');
    return new Response(result.body && JSON.stringify(result.body), { status: result.status });
  });

  return { answers, requests };
}

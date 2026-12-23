import { tellEarned } from './earned.js';

export class ApiError extends Error {
  constructor({ status, code, message, fields = {} }) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function unreachable(status = 0) {
  return new ApiError({
    status,
    code: 'offline',
    message: 'Could not reach Auxi. Check your connection and try again.',
  });
}

function toRequest(method, body) {
  // The browser itself sets the right Content-Type for a file upload.
  if (!body || body instanceof FormData) return { method, body };
  return {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  };
}

function refused(status, error) {
  const failure = new ApiError({ status, ...error });
  // The login may have been renewed since this was sent, so do not ask to log in: the
  // account check that follows (see queryClient.js) finds out whether that is needed.
  if (failure.code === 'not_logged_in') failure.message = 'That did not work. Please try again.';
  return failure;
}

// Every request belongs to the login that was current when it was sent.
let login = new AbortController();

// Called when that login is over. Whatever is still on its way is cancelled, so a
// late answer or error can never reach the next person's screen.
export function cancelRequests() {
  login.abort();
  login = new AbortController();
}

// Gives the server's answer, or null if it is empty. Throws an ApiError.
// `changesLogin` is for requests that begin, renew or end a login: their success still
// counts after the login they were sent from is over. Their failure does not.
export async function api(path, { method = 'GET', body, changesLogin = false } = {}) {
  const { signal } = login;
  const request = toRequest(method, body);
  if (!changesLogin) request.signal = signal;

  let response;
  let data = null;
  let failure = null;
  try {
    response = await fetch(`/api${path}`, request);
    if (response.status !== 204) data = await response.json();
  } catch {
    // Either there was no answer, or it was not JSON. Auxi always sends JSON, so
    // the answer then came from something in front of it, such as a proxy.
    failure = unreachable(response?.status);
  }
  if (!failure && !response.ok) {
    failure = data?.error ? refused(response.status, data.error) : unreachable(response.status);
  }

  if (signal.aborted && (failure || !changesLogin)) {
    // Nobody sees this: the page that asked is gone.
    throw new ApiError({ code: 'cancelled', message: 'You are no longer logged in.' });
  }
  if (failure) throw failure;
  if (data?.earned) tellEarned(data.earned);
  return data;
}

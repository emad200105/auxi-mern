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

// Gives the server's answer, or null if it is empty. Throws an ApiError.
export async function api(path, { method = 'GET', body } = {}) {
  let response;
  let data = null;
  try {
    response = await fetch(`/api${path}`, toRequest(method, body));
    if (response.status !== 204) data = await response.json();
  } catch {
    // Either there was no answer, or it was not JSON. Auxi always sends JSON, so
    // the answer then came from something in front of it, such as a proxy.
    throw unreachable(response?.status);
  }
  if (!response.ok) {
    if (!data?.error) throw unreachable(response.status);
    throw new ApiError({ status: response.status, ...data.error });
  }
  return data;
}

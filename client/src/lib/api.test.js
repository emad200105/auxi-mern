import { expect, test, vi } from 'vitest';
import { failure, fakeServer, notLoggedIn, offline, reply } from '../../test/fakeServer.js';
import { api, ApiError } from './api.js';

const unreachable = {
  code: 'offline',
  message: 'Could not reach Auxi. Check your connection and try again.',
};

test('gives the data, and nothing for an empty answer', async () => {
  const { requests } = fakeServer({
    'PATCH /api/account': reply(200, { account: { id: '1' } }),
    'POST /api/account/logout': reply(204),
  });
  const body = { displayName: 'Sam' };
  expect(await api('/account', { method: 'PATCH', body })).toEqual({ account: { id: '1' } });
  expect(await api('/account/logout', { method: 'POST' })).toBeNull();
  expect(requests[0].body).toEqual(body);
});

test('a refusal keeps the code, message and field messages', async () => {
  const fields = { displayName: 'That display name is taken.' };
  fakeServer({ 'PATCH /api/account': failure(409, 'name_taken', 'Taken', fields) });
  const error = await api('/account', { method: 'PATCH', body: {} }).catch((e) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 409, code: 'name_taken', message: 'Taken', fields });
});

test('being refused for not being logged in gets a neutral message', async () => {
  fakeServer({ 'GET /api/account': notLoggedIn });
  await expect(api('/account')).rejects.toMatchObject({
    status: 401,
    code: 'not_logged_in',
    message: 'That did not work. Please try again.',
  });
});

test('no connection is reported as offline', async () => {
  fakeServer({ 'GET /api/account': offline });
  await expect(api('/account')).rejects.toMatchObject(unreachable);
});

test('an error page from something in front of the server is reported as offline', async () => {
  globalThis.fetch = vi.fn(async () => new Response('<h1>Bad gateway</h1>', { status: 502 }));
  await expect(api('/account')).rejects.toMatchObject(unreachable);
});

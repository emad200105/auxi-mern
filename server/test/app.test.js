import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { User } from '../src/features/accounts/user.model.js';
import { AppError } from '../src/shared/errors.js';
import { startTestApp } from './helpers.js';

function extraRoutes(app) {
  app.get('/api/test/crash', () => {
    throw new Error('secret detail');
  });
  app.get('/api/test/refused', () => {
    throw new AppError(409, 'name_taken', 'That name is taken', { displayName: 'Taken' });
  });
  app.post('/api/test/echo', (req, res) => res.json(req.body));
  app.get('/api/test/items/:id', (req, res) => res.json(req.params));
  app.get('/api/test/users/:id', async (req, res) => res.json(await User.findById(req.params.id)));
  app.get('/api/test/points/:points', async (req, res) => {
    res.json(await User.find({ points: req.params.points }));
  });
}

let server;
let app;

beforeAll(async () => {
  server = await startTestApp({ extraRoutes });
  app = server.app;
});

afterAll(() => server.close());

test('health check answers', async () => {
  const res = await request(app).get('/api/health');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ ok: true, yourAddress: expect.any(String) });
});

test('unknown API address gives the standard error', async () => {
  const res = await request(app).get('/api/nope');
  expect(res.status).toBe(404);
  expect(res.body.error.code).toBe('not_found');
});

test('an AppError is sent with its status, code, message and fields', async () => {
  const res = await request(app).get('/api/test/refused');
  expect(res.status).toBe(409);
  expect(res.body).toEqual({
    error: { code: 'name_taken', message: 'That name is taken', fields: { displayName: 'Taken' } },
  });
});

test('unexpected errors hide their details', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});

  const res = await request(app).get('/api/test/crash');

  expect(res.status).toBe(500);
  expect(res.body.error.code).toBe('server_error');
  expect(JSON.stringify(res.body)).not.toContain('secret detail');
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'secret detail' }));
  log.mockRestore();
});

describe('bad request bodies', () => {
  const post = (body, type = 'application/json') =>
    request(app)
      .post('/api/test/echo')
      .set('Origin', server.config.appOrigin)
      .set('Content-Type', type)
      .send(body);

  test('broken JSON', async () => {
    const res = await post('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_json');
  });

  test('a body over 100 KB', async () => {
    const res = await post(JSON.stringify({ text: 'a'.repeat(101 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('too_large');
  });

  test('a body in a character set the server cannot read', async () => {
    const res = await post('{}', 'application/json; charset=latin9');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('bad_request');
  });
});

test('a badly encoded address is the sender’s mistake', async () => {
  const res = await request(app).get('/api/test/items/%E0%A4%A');
  expect(res.status).toBe(400);
  expect(res.body.error.code).toBe('bad_request');
});

test('a malformed id in an address is not found', async () => {
  const res = await request(app).get('/api/test/users/not-an-id');
  expect(res.status).toBe(404);
  expect(res.body.error).toEqual({ code: 'not_found', message: 'Not found' });
});

test('any other value of the wrong type is still reported as our mistake', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});

  const res = await request(app).get('/api/test/points/many');

  expect(res.status).toBe(500);
  expect(log).toHaveBeenCalledWith(expect.objectContaining({ name: 'CastError', path: 'points' }));
  log.mockRestore();
});

test('browsers keep no answer of the API', async () => {
  const answers = [
    await request(app).get('/api/health').expect(200),
    await request(app).get('/api/test/items/1').expect(200),
    await request(app).get('/api/nope').expect(404),
    await request(app).post('/api/test/echo').send({}).expect(403),
    await request(app).post('/api/test/echo').type('json').send('{"name":').expect(400),
  ];
  for (const answer of answers) expect(answer.headers['cache-control']).toBe('no-store');
});

test('security headers are set', async () => {
  const res = await request(app).get('/api/health');
  expect(res.headers['content-security-policy']).toBeDefined();
  expect(res.headers['x-powered-by']).toBeUndefined();
});

test('clear empties the test database', async () => {
  const things = mongoose.connection.db.collection('things');
  await things.insertOne({ name: 'one' });

  await server.clear();

  expect(await things.countDocuments()).toBe(0);
});

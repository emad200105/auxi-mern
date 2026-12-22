import { access, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { findUser } from '../src/features/accounts/accounts.service.js';
import { User } from '../src/features/accounts/user.model.js';
import { createPictureStore } from '../src/shared/pictures.js';
import { registeredAgent, startTestApp } from './helpers.js';

const maxBytes = 5 * 1024 * 1024;

let server;
let app;
let uploadDir;

beforeAll(async () => {
  server = await startTestApp();
  app = server.app;
  uploadDir = server.config.uploadDir;
});

let warn;

beforeEach(async () => {
  // Refused pictures are logged, which would clutter the output.
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  await server.clear();
});

afterEach(() => vi.restoreAllMocks());

afterAll(() => server.close());

const image = (width = 100, height = 80) =>
  sharp({ create: { width, height, channels: 3, background: '#ff7a59' } });
const upload = (agent, buffer, field = 'picture') =>
  agent.put('/api/account/picture').attach(field, buffer, 'photo.png');
const savedFile = (url) => path.join(uploadDir, path.basename(url));
const filesNow = async () => (await readdir(uploadDir).catch(() => [])).sort();

// An account that already has a picture.
async function withPicture() {
  const { agent } = await registeredAgent(app);
  const res = await upload(agent, await image().png().toBuffer()).expect(200);
  return { agent, url: res.body.account.pictureUrl };
}

async function expectOldPictureKept(agent, url) {
  expect((await agent.get('/api/account')).body.account.pictureUrl).toBe(url);
  await access(savedFile(url));
}

describe('uploading a picture', () => {
  test.each(['jpeg', 'png', 'webp', 'gif'])('accepts %s and saves it as WebP', async (format) => {
    const { agent } = await registeredAgent(app);

    const res = await upload(agent, await image().toFormat(format).toBuffer());

    expect(res.status).toBe(200);
    expect(res.body.account.pictureUrl).toMatch(/^\/uploads\/[0-9a-f-]{36}\.webp$/);
    expect(res.body.account.hasPassword).toBe(true);
    const saved = await sharp(await readFile(savedFile(res.body.account.pictureUrl))).metadata();
    expect(saved).toMatchObject({ format: 'webp', width: 100, height: 80 });
    expect((await agent.get('/api/account')).body).toEqual(res.body);
  });

  test('saved pictures are at most 512px, upright and carry no location data', async () => {
    const { agent } = await registeredAgent(app);
    // Orientation 6: stored sideways, to be shown turned a quarter.
    const photo = await image(1200, 900)
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '51/1 30/1 0/1' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif.includes('N')).toBe(true);

    const res = await upload(agent, photo).expect(200);

    const saved = await sharp(await readFile(savedFile(res.body.account.pictureUrl))).metadata();
    expect(saved).toMatchObject({ width: 384, height: 512 });
    expect(saved.exif).toBeUndefined();
    expect(saved.xmp).toBeUndefined();
    expect(saved.orientation).toBeUndefined();
  });

  test('an animated GIF keeps its first frame only', async () => {
    const { agent } = await registeredAgent(app);
    const red = await image(20, 20).png().toBuffer();
    const blue = await image(20, 20).negate().png().toBuffer();
    const gif = await sharp([red, blue], { join: { animated: true } }).gif().toBuffer();
    expect((await sharp(gif).metadata()).pages).toBe(2);

    const res = await upload(agent, gif).expect(200);

    const saved = await sharp(await readFile(savedFile(res.body.account.pictureUrl))).metadata();
    expect(saved).toMatchObject({ width: 20, height: 20 });
    expect(saved.pages ?? 1).toBe(1);
  });

  test('a file of exactly 5 MB is accepted', async () => {
    const { agent } = await registeredAgent(app);
    const jpeg = await image().jpeg().toBuffer();
    const full = Buffer.concat([jpeg, Buffer.alloc(maxBytes - jpeg.length)]);

    await upload(agent, full).expect(200);
  });

  test.each([
    ['a text file named photo.png', async () => Buffer.from('just some text')],
    ['an empty file', async () => Buffer.alloc(0)],
    ['an SVG', async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')],
    ['a TIFF', () => image().tiff().toBuffer()],
    ['an AVIF', () => image().avif().toBuffer()],
    ['half a JPEG', async () => half(await noise().jpeg().toBuffer())],
    ['half a PNG', async () => half(await noise().png().toBuffer())],
    ['half a WebP', async () => half(await noise().webp().toBuffer())],
    ['half a GIF', async () => half(await noise().gif().toBuffer())],
  ])('%s is refused and the old picture stays', async (_, make) => {
    const { agent, url } = await withPicture();
    const before = await filesNow();

    const res = await upload(agent, await make());

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('not_a_picture');
    expect(await filesNow()).toEqual(before);
    await expectOldPictureKept(agent, url);
  });

  test('logs one line saying why a picture could not be read', async () => {
    const { agent } = await registeredAgent(app);

    await upload(agent, Buffer.from('just some text')).expect(400);

    expect(warn).toHaveBeenCalledOnce();
    const line = warn.mock.calls[0].join(' ');
    expect(line).toMatch(/unsupported image format/);
    expect(line).not.toContain('\n');
  });

  test.each([
    ['over 5 MB', async () => Buffer.alloc(maxBytes + 1)],
    ['over 40 megapixels', () => image(8000, 5001).png().toBuffer()],
  ])('a picture %s is refused and the old picture stays', async (_, make) => {
    const { agent, url } = await withPicture();

    const res = await upload(agent, await make());

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('picture_too_large');
    await expectOldPictureKept(agent, url);
  });

  test.each([
    ['no file', (req) => req],
    ['a JSON body', (req) => req.send({ picture: 'x' })],
    ['a text field', (req) => req.field('picture', 'x')],
    ['the wrong field', (req) => req.attach('photo', Buffer.from('x'), 'a.png')],
    [
      'two files',
      (req) =>
        req
          .attach('picture', Buffer.from('x'), 'a.png')
          .attach('picture', Buffer.from('x'), 'b.png'),
    ],
    [
      'a broken form',
      (req) => req.set('Content-Type', 'multipart/form-data; boundary=x').send('--x\r\nnonsense'),
    ],
    ['a form without a boundary', (req) => req.set('Content-Type', 'multipart/form-data').send('x')],
  ])('%s is refused', async (_, fill) => {
    const { agent } = await registeredAgent(app);

    const res = await fill(agent.put('/api/account/picture'));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('not_a_picture');
  });

  test('replacing a picture deletes the old file', async () => {
    const { agent, url } = await withPicture();

    const res = await upload(agent, await image().png().toBuffer()).expect(200);

    expect(res.body.account.pictureUrl).not.toBe(url);
    await expect(access(savedFile(url))).rejects.toThrow('ENOENT');
    await access(savedFile(res.body.account.pictureUrl));
  });

  test('two uploads at once leave one picture, and its file', async () => {
    const { agent } = await withPicture();
    const before = (await filesNow()).length;
    const png = await image().png().toBuffer();

    const replies = await Promise.all([upload(agent, png), upload(agent, png)]);

    expect(replies.map((res) => res.status)).toEqual([200, 200]);
    const { account } = (await agent.get('/api/account')).body;
    await access(savedFile(account.pictureUrl));
    expect(await filesNow()).toHaveLength(before);
  });

  test('still succeeds when the old file cannot be deleted', async () => {
    const { agent, url } = await withPicture();
    vi.spyOn(app.locals.pictures, 'remove').mockRejectedValue(new Error('disk trouble'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await upload(agent, await image().png().toBuffer());

    expect(res.status).toBe(200);
    expect(res.body.account.pictureUrl).not.toBe(url);
    expect(log).toHaveBeenCalledOnce();
  });

  test('removes the new file when the account cannot be saved', async () => {
    const { agent, url } = await withPicture();
    const before = await filesNow();
    vi.spyOn(User, 'findByIdAndUpdate').mockRejectedValue(new Error('database trouble'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await upload(agent, await image().png().toBuffer());

    expect(res.status).toBe(500);
    expect(await filesNow()).toEqual(before);
    await expectOldPictureKept(agent, url);
  });

  test('the 21st upload is stopped', async () => {
    const config = { ...server.config, attemptLimits: true };
    const limited = createApp({ config, mongoClient: server.mongoClient, findUser });
    const { agent } = await registeredAgent(limited);
    for (let attempt = 1; attempt <= 20; attempt++) {
      await upload(agent, Buffer.from('x')).expect(400);
    }

    const res = await upload(agent, Buffer.from('x'));

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('too_many_attempts');
  });
});

describe('removing the picture', () => {
  test('clears it from the account and deletes the file', async () => {
    const { agent, url } = await withPicture();

    const res = await agent.delete('/api/account/picture');

    expect(res.status).toBe(200);
    expect(res.body.account.pictureUrl).toBeNull();
    expect((await agent.get('/api/account')).body).toEqual(res.body);
    await expect(access(savedFile(url))).rejects.toThrow('ENOENT');
  });

  test('is fine without a picture', async () => {
    const { agent } = await registeredAgent(app);

    const res = await agent.delete('/api/account/picture');

    expect(res.status).toBe(200);
    expect(res.body.account.pictureUrl).toBeNull();
  });
});

describe('serving pictures', () => {
  test('sends the saved file, to be kept for long', async () => {
    const { url } = await withPicture();

    const res = await request(app).get(url);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/webp');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  test('a missing file is a 404, never the website', async () => {
    const config = { ...server.config, isProduction: true };
    const production = createApp({
      config,
      mongoClient: server.mongoClient,
      findUser,
      clientDir: uploadDir,
    });
    await writeFile(path.join(uploadDir, 'index.html'), 'the website');

    for (const url of ['/uploads/missing.webp', '/uploads/', '/uploads']) {
      const res = await request(production).get(url);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('not_found');
    }
  });
});

describe('the picture store', () => {
  test('ignores a file that is already gone', async () => {
    const store = createPictureStore(server.config);
    const { key } = await store.save(Buffer.from('x'));

    await store.remove(key);

    await expect(store.remove(key)).resolves.toBeUndefined();
  });

  test('leaves no partly written file when writing fails', async () => {
    const dir = path.join(uploadDir, 'partial');
    const store = createPictureStore({ uploadDir: dir });
    async function* failingHalfway() {
      yield Buffer.from('half');
      throw new Error('disk full');
    }

    await expect(store.save(failingHalfway())).rejects.toThrow('disk full');

    expect(await readdir(dir)).toEqual([]);
  });

  test('never deletes anything outside its folder', async () => {
    const store = createPictureStore({ uploadDir: path.join(uploadDir, 'inner') });
    await store.save(Buffer.from('x'));
    const outside = path.join(uploadDir, 'outside.webp');
    await writeFile(outside, 'keep me');

    for (const key of ['../outside.webp', outside, '..', '.', '']) await store.remove(key);

    await access(outside);
  });
});

// Random dots do not compress away, so half the file is really missing.
function noise() {
  return sharp({
    create: {
      width: 200,
      height: 200,
      channels: 3,
      background: '#000000',
      noise: { type: 'gaussian', mean: 128, sigma: 40 },
    },
  });
}

function half(buffer) {
  return buffer.subarray(0, buffer.length / 2);
}

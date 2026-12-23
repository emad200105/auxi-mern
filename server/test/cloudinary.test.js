import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { sign } from '../src/shared/cloudinary.js';
import { createPictureStore } from '../src/shared/pictures.js';

const cloudinary = { cloudName: 'my-cloud', apiKey: '123', apiSecret: 'secret' };
const store = createPictureStore({ cloudinary });
let answer;
let requests;

beforeEach(() => {
  requests = [];
  answer = () => Response.json({ secure_url: 'https://res.cloudinary.com/my-cloud/a.webp' });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, { body }) => {
    requests.push({ url, ...Object.fromEntries(body) });
    return answer();
  });
});
afterEach(() => vi.restoreAllMocks());

test('signs in the same way as the library of Cloudinary', () => {
  // Made with cloudinary.utils.api_sign_request of its own npm package.
  const params = { public_id: 'auxi/a-b', invalidate: true, timestamp: 1700000000 };
  expect(sign(params, 'secret')).toBe('02af6c52393c03c5c2e90ed8cc51c91295ba3e42');
});

test('saves a picture under a new name, without sending the secret', async () => {
  const picture = await store.save(Buffer.from('picture'));
  expect(picture).toEqual({
    key: expect.stringMatching(/^auxi\/[\w-]{36}$/),
    url: 'https://res.cloudinary.com/my-cloud/a.webp',
  });
  const [sent] = requests;
  expect(sent.url).toBe('https://api.cloudinary.com/v1_1/my-cloud/image/upload');
  expect(sent).toMatchObject({ public_id: picture.key, api_key: '123' });
  expect(sent.signature).toBe(sign({ public_id: picture.key, timestamp: sent.timestamp }, 'secret'));
  expect(await sent.file.text()).toBe('picture');
  expect(Object.values(sent)).not.toContain('secret');
});

test('removes one, also from the caches', async () => {
  await store.remove('auxi/x');
  expect(requests[0]).toMatchObject({ public_id: 'auxi/x', invalidate: 'true' });
  expect(requests[0].url).toMatch(/\/image\/destroy$/);
});

test('trouble at Cloudinary gives a message the person can act on', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  answer = () => new Response('', { status: 500 });
  await expect(store.save(Buffer.from('x'))).rejects.toMatchObject({ code: 'picture_not_saved' });
});

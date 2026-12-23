import { createHash, randomUUID } from 'node:crypto';
import { AppError } from './errors.js';

const api = 'https://api.cloudinary.com/v1_1';

// Cloudinary checks that a request comes from us by a hash over what is asked and the
// secret, which itself is never sent.
export function sign(params, secret) {
  const text = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join('&');
  return createHash('sha1').update(text + secret).digest('hex');
}

// Pictures kept at Cloudinary, for hosting that forgets files, such as Render's free plan.
export function createCloudinaryStore({ cloudName, apiKey, apiSecret }) {
  async function send(action, params, file) {
    const signed = { ...params, timestamp: Math.floor(Date.now() / 1000) };
    const form = new FormData();
    for (const [name, value] of Object.entries(signed)) form.append(name, String(value));
    form.append('api_key', apiKey);
    form.append('signature', sign(signed, apiSecret));
    if (file) form.append('file', new Blob([file], { type: 'image/webp' }), 'picture.webp');
    const response = await fetch(`${api}/${cloudName}/image/${action}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`Cloudinary answered ${response.status} to ${action}`);
    return response.json();
  }

  return {
    async save(buffer) {
      const key = `auxi/${randomUUID()}`;
      try {
        const { secure_url: url } = await send('upload', { public_id: key }, buffer);
        return { key, url };
      } catch (error) {
        console.error(error);
        throw new AppError(502, 'picture_not_saved', 'The picture could not be saved. Try again.');
      }
    },
    async remove(key) {
      // `invalidate` also takes it out of Cloudinary's caches.
      await send('destroy', { public_id: key, invalidate: true });
    },
  };
}

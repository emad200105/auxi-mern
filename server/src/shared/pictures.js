import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import sharp from 'sharp';
import { AppError } from './errors.js';

const maxBytes = 5 * 1024 * 1024;
const maxPixels = 40_000_000;
const acceptedFormats = ['jpeg', 'png', 'webp', 'gif'];
const keyPattern = /^[\w-]+\.webp$/;

const notAPicture = () =>
  new AppError(400, 'not_a_picture', 'Choose a JPG, PNG, WebP or GIF picture.');
const tooLarge = () =>
  new AppError(413, 'picture_too_large', 'Choose a picture of at most 5 MB and 40 megapixels.');

// Pictures kept in a local folder. Other places to keep them only need the same
// `save` and `remove`.
export function createPictureStore({ uploadDir }) {
  return {
    async save(buffer) {
      // Never the uploaded name, which the sender chooses.
      const key = `${randomUUID()}.webp`;
      await mkdir(uploadDir, { recursive: true });
      const file = path.join(uploadDir, key);
      try {
        await writeFile(file, buffer);
      } catch (error) {
        // What was written is no use. The first error is the one to report.
        await rm(file, { force: true }).catch(console.error);
        throw error;
      }
      return { key, url: `/uploads/${key}` };
    },

    async remove(key) {
      // Only names like the ones `save` makes, so nothing outside the folder.
      if (!keyPattern.test(key)) return;
      // `force` ignores a file that is already gone.
      await rm(path.join(uploadDir, key), { force: true });
    },
  };
}

// The content decides what a file is, not its name. Re-saving it drops location and
// other hidden data, and anything else packed into the file.
async function toSafePicture(buffer) {
  try {
    // Reads only the header, so the size can be checked before decoding.
    const { format, width, height } = await sharp(buffer, { limitInputPixels: false }).metadata();
    if (!acceptedFormats.includes(format)) throw notAPicture();
    if (width * height > maxPixels) throw tooLarge();

    // An animation keeps its first frame, as Sharp reads only that by default.
    return await sharp(buffer)
      .rotate()
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .webp()
      .toBuffer();
  } catch (error) {
    if (error instanceof AppError) throw error;
    // Usually a damaged or unknown file, but Sharp does not say, so keep a trace
    // in case the trouble is ours.
    console.warn(`Could not read a picture: ${error.message.replace(/\s*\n\s*/g, ' ')}`);
    throw notAPicture();
  }
}

// Gives `req.picture`: the uploaded picture, checked and ready to save.
export function readPicture(field) {
  const readUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
  }).single(field);

  return (req, res, next) => {
    readUpload(req, res, async (error) => {
      if (error) return next(error.code === 'LIMIT_FILE_SIZE' ? tooLarge() : notAPicture());
      if (!req.file) return next(notAPicture());
      try {
        req.picture = await toSafePicture(req.file.buffer);
        next();
      } catch (failure) {
        next(failure);
      }
    });
  };
}

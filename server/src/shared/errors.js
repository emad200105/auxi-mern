import mongoose from 'mongoose';

export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// Someone else's item is missing too, so nobody can find out that it exists.
export function found(item) {
  if (!item) throw new AppError(404, 'not_found', 'Not found');
  return item;
}

export function notFound(req, res, next) {
  next(new AppError(404, 'not_found', 'Not found'));
}

// Express and its JSON reader put a `status` on mistakes made by the sender.
function fromExpress(error) {
  if (error.type === 'entity.parse.failed') {
    return new AppError(400, 'invalid_json', 'The request is not valid JSON');
  }
  if (error.type === 'entity.too.large') {
    return new AppError(413, 'too_large', 'The request is too large');
  }
  if (error.status >= 400 && error.status < 500) {
    return new AppError(error.status, 'bad_request', 'The request could not be read');
  }
  return null;
}

// Ids come from the address, so one that cannot be an id is a page that does not exist. A
// wrong value for any other field would be our own mistake.
function fromMongoose(error) {
  if (error instanceof mongoose.Error.CastError && error.kind === 'ObjectId') {
    return new AppError(404, 'not_found', 'Not found');
  }
  return null;
}

// Express recognises an error handler by its four arguments.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let known = error instanceof AppError ? error : (fromExpress(error) ?? fromMongoose(error));
  if (!known) {
    console.error(error);
    known = new AppError(500, 'server_error', 'Something went wrong. Please try again.');
  }

  const { status, code, message, fields } = known;
  res.status(status).json({ error: { code, message, fields } });
}

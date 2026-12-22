import mongoose from 'mongoose';

// Waits for the unique indexes, so they hold from the first request. Only models
// that have been imported by now are included.
export async function createIndexes() {
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

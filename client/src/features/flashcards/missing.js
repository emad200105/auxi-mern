// A deck or card can be deleted in another tab or on another device.

const isMissing = (error) => error.code === 'not_found';

// For .catch(): says it better than the server's "Not found".
export function explainMissing(what) {
  return (error) => {
    if (isMissing(error)) error.message = `This ${what} doesn't exist any more.`;
    throw error;
  };
}

// For .catch() after deleting: already gone is just as good.
export function ignoreMissing(error) {
  if (!isMissing(error)) throw error;
}

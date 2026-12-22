const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const maxBytes = 5 * 1024 * 1024;

// For the `accept` of a file input.
export const acceptedPictures = acceptedTypes.join(',');

// Gives what is wrong with a chosen file, in the server's words, or null. The server
// checks again, by content.
export function pictureProblem(file) {
  if (!acceptedTypes.includes(file.type)) return 'Choose a JPG, PNG, WebP or GIF picture.';
  if (file.size > maxBytes) return 'Choose a picture of at most 5 MB and 40 megapixels.';
  return null;
}

// Gives the picture as a data: address. The server's security rules do not allow the
// shorter blob: addresses.
export function readPreview(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

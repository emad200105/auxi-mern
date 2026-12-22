// Where to go after logging in. Only addresses inside Auxi are accepted: one slash,
// because browsers read `//site` and `/\site` as another website.
export function returnAddress(from) {
  return /^\/(?![/\\])/.test(from) ? from : '/';
}

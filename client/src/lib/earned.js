// The server says in its answer when something has earned points: { action, points, total,
// isLast }. api.js passes that on here, whatever was asked, so no page has to look for it.
let listener = () => {};

export function tellEarned(earned) {
  listener(earned);
}

// Returns a function that stops listening.
export function onEarned(callback) {
  listener = callback;
  return () => {
    if (listener === callback) listener = () => {};
  };
}

// Screen readers often miss a message that arrives together with its live
// region, so this one region is on the page from the start and only its text changes.
const region = document.createElement('div');
region.setAttribute('role', 'status');
region.className = 'sr-only';
document.body.append(region);

// Returns a function that takes the message away again.
export function announce(message) {
  region.textContent = message;
  return () => {
    if (region.textContent === message) region.textContent = '';
  };
}

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, expect, vi } from 'vitest';

// React and the libraries only say that something is wrong in the console, where nobody
// would see it.
const problems = [];
console.error = (...parts) => problems.push(parts.join(' '));
afterEach(() => {
  cleanup();
  expect(problems.splice(0)).toEqual([]);
});

vi.mock('../src/lib/socket.js', () => import('./fakeSocket.js'));

// jsdom has no scrolling.
window.scrollTo = vi.fn();

// jsdom has <dialog> but not showModal. This copies the parts of the browser's
// behaviour the tests rely on: Escape closes unless the page cancels it, and focus
// goes back afterwards.
const openers = new WeakMap();

HTMLDialogElement.prototype.showModal = function showModal() {
  openers.set(this, document.activeElement);
  this.open = true;
  this.querySelector('input, button')?.focus();
};

HTMLDialogElement.prototype.close = function close() {
  if (!this.open) return;
  this.open = false;
  openers.get(this)?.focus();
  this.dispatchEvent(new Event('close'));
};

document.addEventListener('keydown', (event) => {
  const dialog = document.querySelector('dialog[open]');
  if (event.key !== 'Escape' || !dialog) return;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
});

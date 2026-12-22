import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(cleanup);

// jsdom has no scrolling.
window.scrollTo = vi.fn();

// jsdom has <dialog> but not showModal. This copies the parts of the browser's
// behaviour the tests rely on: Escape closes, and focus goes back afterwards.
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
  if (event.key === 'Escape') document.querySelector('dialog[open]')?.close();
});

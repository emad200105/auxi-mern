import { useEffect } from 'react';

// For a part of the page that takes the place of what had the focus. The focus goes to
// the same place as on a new page.
export function useFocusPage() {
  useEffect(() => document.querySelector('main').focus({ preventScroll: true }), []);
}

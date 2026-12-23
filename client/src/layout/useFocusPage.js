import { useEffect } from 'react';

// For a part of the page that takes the place of what had the focus. If the focus got
// lost by that, it goes to the same place as on a new page.
export function useFocusPage() {
  useEffect(() => {
    if (document.activeElement !== document.body) return;
    document.querySelector('main').focus({ preventScroll: true });
  }, []);
}

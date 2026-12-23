import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

// Starts each new page at its top, for the eye and for the keyboard.
export function useStartAtTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const lastPathname = useRef(pathname);

  // A layout effect, because those run before the page's own effects: a page that moves
  // the focus itself, such as a review to its question, then has the last word.
  useLayoutEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    document.querySelector('main')?.focus({ preventScroll: true });
    // On Back and Forward the browser returns to where the person was.
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [pathname, navigationType]);
}

import { useEffect } from 'react';

const places = 'section, article, ul, ol, main';

// When the button someone just used disappears, such as that of a deleted item, browsers
// forget the focus and the keyboard starts again at the top of the page. This puts it on
// the nearest part around it that is still there.
export function useKeepFocus(ref) {
  useEffect(() => {
    const main = ref.current;
    let last = null;
    let around = [];

    function remember({ target }) {
      last = target;
      around = [];
      for (let part = target.parentElement; part; part = part.parentElement) {
        if (part.matches(places)) around.push(part);
        if (part === main) break;
      }
    }
    // Leaving on purpose, such as with a click beside it.
    function leave() {
      queueMicrotask(() => {
        if (last?.isConnected && document.activeElement === document.body) last = null;
      });
    }
    function rescue() {
      if (!last || last.isConnected || document.activeElement !== document.body) return;
      last = null;
      const place = around.find((part) => part.isConnected);
      if (!place) return;
      if (!place.hasAttribute('tabindex')) place.tabIndex = -1;
      place.focus({ preventScroll: true });
    }

    const observer = new MutationObserver(rescue);
    observer.observe(main, { childList: true, subtree: true });
    main.addEventListener('focusin', remember);
    main.addEventListener('focusout', leave);
    return () => {
      observer.disconnect();
      main.removeEventListener('focusin', remember);
      main.removeEventListener('focusout', leave);
    };
  }, [ref]);
}

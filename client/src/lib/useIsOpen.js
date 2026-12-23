import { useCallback, useEffect, useRef } from 'react';

// Gives a function that tells whether this part of the page is still there. For work that
// takes a while and must not, for example, change pages after the person has left.
export function useIsOpen() {
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return useCallback(() => isOpen.current, []);
}

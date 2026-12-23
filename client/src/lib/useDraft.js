import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

// Keeps what was typed but not saved when the person goes to another page, until they come
// back or somebody else logs in. `take()` gives it and forgets it.
export function useDraft(key) {
  const queryClient = useQueryClient();
  const [queryKey] = useState(() => ['draft', key]);
  const [draft] = useState(() => queryClient.getQueryData(queryKey));
  const unsaved = useRef(null);

  useEffect(() => {
    queryClient.removeQueries({ queryKey, exact: true });
    // The browser asks first when the tab is closed or loaded again.
    const ask = (event) => unsaved.current && event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => {
      window.removeEventListener('beforeunload', ask);
      if (!unsaved.current) return;
      queryClient.setQueryDefaults(queryKey, { gcTime: Infinity });
      queryClient.setQueryData(queryKey, unsaved.current);
    };
  }, [queryClient, queryKey]);

  // To be called with the values as long as they are not saved, otherwise with null.
  function keep(values) {
    unsaved.current = values;
  }
  return { draft, keep };
}

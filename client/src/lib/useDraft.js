import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../features/accounts/useAccount.js';

// Keeps what was typed but not saved when the person goes to another page, until they come
// back or somebody else logs in. `draft` is what was kept, if anything.
export function useDraft(key) {
  const queryClient = useQueryClient();
  const { account } = useAccount();
  const [queryKey] = useState(() => ['draft', account.id, key]);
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
  // To be called once they are saved. The person may have gone to another page meanwhile,
  // and then they were already put away.
  function forget() {
    unsaved.current = null;
    queryClient.removeQueries({ queryKey, exact: true });
  }
  return { draft, keep, forget };
}

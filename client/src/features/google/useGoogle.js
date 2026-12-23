import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { goTo } from '../../lib/goTo.js';

// The server only offers Google when it has been set up there.
export function useHasGoogle() {
  const { data } = useQuery({
    queryKey: ['google'],
    queryFn: async () => (await api('/google')).isAvailable,
    staleTime: Infinity,
  });
  return Boolean(data);
}

// `how` is 'login' or 'connect'. The browser leaves for Google, and comes back to a page
// with `?google=` in its address: see google.routes.js on the server.
export function useGoToGoogle(how) {
  return useMutation({
    mutationFn: async () => goTo((await api(`/google/${how}`, { method: 'POST' })).url),
  });
}

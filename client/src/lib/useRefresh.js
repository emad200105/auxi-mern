import { useQueryClient } from '@tanstack/react-query';

// To be called after a change to one kind of thing, such as 'tasks'. What is on screen
// loads again right away, the rest when it is next shown.
export function useRefresh(kind) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [kind] });
}

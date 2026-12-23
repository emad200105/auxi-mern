import { useQueryClient } from '@tanstack/react-query';

// Blocking changes what is seen everywhere people meet.
export function useRefreshSocial() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['people', 'posts', 'chats'].map((kind) => queryClient.invalidateQueries({ queryKey: [kind] })),
    );
}

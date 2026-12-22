import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { endSession } from './features/accounts/accountCache.js';

export function createQueryClient() {
  // Any request can find out that the person is no longer logged in.
  const onError = (error) => {
    if (error.code === 'not_logged_in') return endSession(queryClient);
  };

  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      // Without 'always', a request made without a connection waits for one
      // instead of failing, so the person would never see a message.
      queries: { networkMode: 'always', retry: false },
      // Sent values can include passwords, so they are not kept afterwards.
      mutations: { networkMode: 'always', gcTime: 0 },
    },
  });
  return queryClient;
}

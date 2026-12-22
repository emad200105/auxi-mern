import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { checkAccount } from './features/accounts/accountCache.js';

export function createQueryClient() {
  // Any request can find out that the person is no longer logged in. It may also have
  // been sent just before the login was renewed, so only the account check decides.
  const onError = async (error) => {
    if (error.code !== 'not_logged_in') return;
    await checkAccount(queryClient);
    // Only seen by someone who turned out to be logged in, or could not be checked.
    error.message = 'That did not work. Please try again.';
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

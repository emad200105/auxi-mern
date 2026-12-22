import { useQuery } from '@tanstack/react-query';
import { accountKey, fetchAccount } from './accountCache.js';

export function useAccount() {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: accountKey,
    queryFn: fetchAccount,
    // Asked once, then only when the tab is shown again: another tab may have
    // logged out meanwhile.
    staleTime: Infinity,
    refetchOnWindowFocus: 'always',
  });

  return {
    account: data?.account ?? null,
    notice: data?.notice,
    onPurpose: data?.onPurpose,
    // Once the account is known, a failed later check changes nothing on screen.
    isLoading: !data && (isFetching || !error),
    error: !data && !isFetching ? error : null,
    retry: refetch,
  };
}

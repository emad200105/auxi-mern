import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { leaveAccount, startSession } from '../accounts/accountCache.js';

export function useOpenDemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const body = { timeZone };
      const { account } = await api('/demo', { method: 'POST', body, changesLogin: true });
      await startSession(queryClient, account);
    },
  });
}

export function useEndDemo(account) {
  const queryClient = useQueryClient();
  return async () => {
    await api('/demo', { method: 'DELETE', changesLogin: true });
    await leaveAccount(queryClient, account, 'The demo is over, and everything in it is deleted.');
  };
}

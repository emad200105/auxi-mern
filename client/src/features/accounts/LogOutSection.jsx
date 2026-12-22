import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { leaveAccount } from './accountCache.js';

export function LogOutSection({ account }) {
  const queryClient = useQueryClient();
  const logOut = useMutation({
    mutationFn: async () => {
      await api('/account/logout', { method: 'POST', changesLogin: true });
      await leaveAccount(queryClient, account);
    },
  });

  return (
    <Panel title="Log out">
      <p>This logs you out on this device only.</p>
      {logOut.error && (
        <StatusMessage kind="error">
          {`You're still logged in. ${logOut.error.message}`}
        </StatusMessage>
      )}
      <Button variant="plain" busy={logOut.isPending} onClick={() => logOut.mutate()}>
        Log out
      </Button>
    </Panel>
  );
}

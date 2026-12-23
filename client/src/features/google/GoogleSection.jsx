import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { Button } from '../../components/Button.jsx';
import { Panel } from '../../components/Panel.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { recheckAccount } from '../accounts/accountCache.js';
import { useGoToGoogle, useHasGoogle } from './useGoogle.js';

const outcomes = {
  connected: { kind: 'success', text: 'Google is connected. You can log in with it from now on.' },
  taken: { kind: 'error', text: 'That Google account belongs to another Auxi account.' },
  failed: { kind: 'error', text: 'Connecting Google did not work. Please try again.' },
};

export function GoogleSection({ account }) {
  const queryClient = useQueryClient();
  const hasGoogle = useHasGoogle();
  const go = useGoToGoogle('connect');
  const [params, setParams] = useSearchParams();
  const outcome = outcomes[params.get('google')];
  const disconnect = useMutation({
    mutationFn: async () => {
      await api('/google', { method: 'DELETE' });
      setParams({}, { replace: true });
      await recheckAccount(queryClient);
    },
  });
  const error = go.error ?? disconnect.error;
  if (!hasGoogle) return null;

  return (
    <Panel title="Google">
      {outcome && !error && <StatusMessage kind={outcome.kind}>{outcome.text}</StatusMessage>}
      {error && <StatusMessage kind="error">{error.message}</StatusMessage>}
      {!account.hasGoogle && (
        <>
          <p>Connect Google to log in without your password.</p>
          <Button variant="plain" busy={go.isPending} onClick={() => go.mutate()}>
            Connect Google
          </Button>
        </>
      )}
      {account.hasGoogle && !account.hasPassword && <p>You log in with Google.</p>}
      {account.hasGoogle && account.hasPassword && (
        <>
          <p>You can log in with Google or with your password.</p>
          <Button variant="plain" busy={disconnect.isPending} onClick={() => disconnect.mutate()}>
            Disconnect Google
          </Button>
        </>
      )}
    </Panel>
  );
}

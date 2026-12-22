import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/Button.jsx';
import { Dialog } from '../../components/Dialog.jsx';
import { StatusMessage } from '../../components/StatusMessage.jsx';
import { api } from '../../lib/api.js';
import { updateAccount } from './accountCache.js';

export function RemovePictureDialog({ onClose, onRemoved }) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      const { account: saved } = await api('/account/picture', { method: 'DELETE' });
      await updateAccount(queryClient, saved, ['pictureUrl']);
    },
  });

  return (
    <Dialog open title="Remove your picture?" busy={remove.isPending} onClose={onClose}>
      <p>The first letter of your name will be shown instead.</p>
      {remove.error && <StatusMessage kind="error">{remove.error.message}</StatusMessage>}
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="danger"
          busy={remove.isPending}
          onClick={() => remove.mutate(undefined, { onSuccess: onRemoved })}
        >
          Remove picture
        </Button>
        <Button variant="plain" disabled={remove.isPending} onClick={onClose}>
          Keep picture
        </Button>
      </div>
    </Dialog>
  );
}

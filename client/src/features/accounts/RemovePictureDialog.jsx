import { useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { api } from '../../lib/api.js';
import { updateAccount } from './accountCache.js';

export function RemovePictureDialog({ onClose, onRemoved }) {
  const queryClient = useQueryClient();

  async function remove() {
    const { account: saved } = await api('/account/picture', { method: 'DELETE' });
    await updateAccount(queryClient, saved, ['pictureUrl']);
  }

  return (
    <ConfirmDialog
      title="Remove your picture?"
      confirmLabel="Remove picture"
      cancelLabel="Keep picture"
      onConfirm={remove}
      onConfirmed={onRemoved}
      onClose={onClose}
    >
      <p>The first letter of your name will be shown instead.</p>
    </ConfirmDialog>
  );
}

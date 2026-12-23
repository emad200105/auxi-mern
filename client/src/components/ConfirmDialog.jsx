import { useMutation } from '@tanstack/react-query';
import { Button } from './Button.jsx';
import { Dialog } from './Dialog.jsx';
import { StatusMessage } from './StatusMessage.jsx';

// Asks before something is deleted. `onConfirm` does it and returns a promise; the
// dialog stays open while that runs, and shows the message if it fails. The page
// closes the dialog when `onClose` or `onConfirmed` is called.
export function ConfirmDialog({
  title,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onConfirmed,
  onClose,
  children,
}) {
  const confirm = useMutation({ mutationFn: onConfirm });

  return (
    <Dialog open title={title} busy={confirm.isPending} onClose={onClose}>
      {children}
      {confirm.error && <StatusMessage kind="error">{confirm.error.message}</StatusMessage>}
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="danger"
          busy={confirm.isPending}
          onClick={() => confirm.mutate(undefined, { onSuccess: onConfirmed })}
        >
          {confirmLabel}
        </Button>
        <Button variant="plain" disabled={confirm.isPending} onClick={onClose}>
          {cancelLabel}
        </Button>
      </div>
    </Dialog>
  );
}

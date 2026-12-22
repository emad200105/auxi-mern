import { CircleAlert, Inbox, LoaderCircle } from 'lucide-react';
import { Button } from './Button.jsx';

const kinds = {
  loading: { Icon: LoaderCircle, role: 'status', look: 'border-transparent', iconLook: 'animate-spin' },
  empty: { Icon: Inbox, look: 'border-transparent bg-grey' },
  error: { Icon: CircleAlert, role: 'alert', look: 'border-ink bg-white', iconLook: 'fill-coral' },
};

export function StatusMessage({ kind, children, onRetry }) {
  const { Icon, role, look, iconLook = '' } = kinds[kind];
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-desk border-2 p-4 ${look}`}
    >
      <div role={role} className="flex min-w-0 items-start gap-2.5">
        <Icon aria-hidden="true" size={22} className={`shrink-0 ${iconLook}`} />
        <div className="min-w-0">{children}</div>
      </div>
      {onRetry && (
        <Button variant="plain" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

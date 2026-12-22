import { CircleAlert, CircleCheck, Inbox, Info, LoaderCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { announce } from '../lib/announce.js';
import { Button } from './Button.jsx';

const kinds = {
  loading: {
    Icon: LoaderCircle,
    look: 'border-transparent',
    iconLook: 'animate-spin',
    announced: true,
  },
  success: { Icon: CircleCheck, look: 'border-transparent bg-sky', announced: true },
  notice: { Icon: Info, look: 'border-transparent bg-sky', announced: true },
  empty: { Icon: Inbox, look: 'border-transparent bg-grey' },
  error: { Icon: CircleAlert, look: 'border-ink bg-white', iconLook: 'fill-coral' },
};

export function StatusMessage({ kind, children, onRetry }) {
  const { Icon, look, iconLook = '', announced } = kinds[kind];
  const textRef = useRef(null);

  useEffect(() => {
    if (announced) return announce(textRef.current.textContent);
  }, [announced, children]);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-desk border-2 p-4 ${look}`}
    >
      <div
        role={kind === 'error' ? 'alert' : undefined}
        className="flex min-w-0 items-start gap-2.5"
      >
        <Icon aria-hidden="true" size={22} className={`shrink-0 ${iconLook}`} />
        <div ref={textRef} className="min-w-0">
          {children}
        </div>
      </div>
      {onRetry && (
        <Button variant="plain" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

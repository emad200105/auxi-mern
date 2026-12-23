import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { useEndDemo } from './useDemo.js';

// Above every page of a demo.
export function DemoBanner({ account }) {
  const [isAsking, setIsAsking] = useState(false);
  const end = useEndDemo(account);
  const endsAt = new Date(account.demoEndsAt);
  const day = endsAt.toLocaleDateString('en', { month: 'long', day: 'numeric' });
  const time = endsAt.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  return (
    <section
      aria-label="Demo"
      className="flex items-center gap-2 rounded-desk border-2 border-ink bg-grey py-0.5 pr-1.5 pl-4"
    >
      <p className="min-w-0 flex-1 text-sm">
        Your own demo, until {day}, {time}
      </p>
      <button
        type="button"
        onClick={() => setIsAsking(true)}
        className="min-h-11 shrink-0 rounded-desk px-2 text-sm font-semibold underline underline-offset-3 hover:bg-white"
      >
        End demo
      </button>
      {isAsking && (
        <ConfirmDialog
          title="End the demo?"
          confirmLabel="End demo"
          cancelLabel="Stay in the demo"
          onConfirm={end}
          onClose={() => setIsAsking(false)}
        >
          <p>Everything in it is deleted now. You can then create an account or log in.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef } from 'react';

// `busy` keeps the dialog open while a request is running. `isWide` is for pictures.
export function Dialog({ open, title, busy = false, isWide = false, onClose, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  // A layout effect, so that a dialog removed while open is closed before it
  // leaves the page: closing is what makes the browser return the focus.
  useLayoutEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  const closedByBrowser = () => {
    // Also runs after the page itself closed the dialog, which needs no telling.
    if (open && !dialogRef.current.open) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Chrome lets a second Escape past preventDefault, but not past closedby.
      // Safari may not know closedby, so both are needed.
      closedby={busy ? 'none' : undefined}
      onCancel={(event) => busy && event.preventDefault()}
      onClose={closedByBrowser}
      className={`m-auto max-h-[calc(100dvh-2rem)] ${isWide ? 'w-[min(70rem,calc(100%-2rem))]' : 'w-[min(30rem,calc(100%-2rem))]'} overflow-y-auto overscroll-contain rounded-desk border-2 border-ink bg-white p-5.5 text-ink backdrop:bg-ink/60`}
    >
      {/* Rendered only while open, so a reopened dialog starts fresh. */}
      {open && (
        <div className="flex flex-col gap-4">
          <h2 id={titleId} className="pr-11 text-[22px] leading-tight font-bold">
            {title}
          </h2>
          {children}
          {/* Last, so the browser first focuses the dialog's own content. */}
          <button
            type="button"
            aria-label="Close"
            aria-disabled={busy || undefined}
            onClick={() => !busy && onClose()}
            className="absolute top-3 right-3 grid size-11 place-items-center rounded-desk hover:bg-grey aria-disabled:opacity-40"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
      )}
    </dialog>
  );
}

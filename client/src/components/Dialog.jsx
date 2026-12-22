import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

export function Dialog({ open, title, onClose, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      // Also fires after the page itself closed the dialog, which needs no telling.
      onClose={() => open && onClose()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-2rem))] overflow-y-auto overscroll-contain rounded-desk border-2 border-ink bg-white p-5.5 text-ink backdrop:bg-ink/60"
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
            onClick={onClose}
            className="absolute top-3 right-3 grid size-11 place-items-center rounded-desk hover:bg-grey"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </div>
      )}
    </dialog>
  );
}

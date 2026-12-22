import { CircleAlert } from 'lucide-react';
import { useId } from 'react';

export function Field({ label, name, error, hint, ...inputProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="self-start font-semibold">
        {label}
      </label>
      <input
        {...inputProps}
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`min-h-11 w-full rounded-desk border-2 border-ink px-3 text-base disabled:border-muted disabled:bg-grey disabled:text-muted ${error ? 'bg-coral/15' : 'bg-white'}`}
      />
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-medium">
          <CircleAlert aria-hidden="true" size={18} className="shrink-0 fill-coral" />
          {error}
        </p>
      )}
    </div>
  );
}

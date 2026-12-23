import { useId } from 'react';

export function Checkbox({ label, hint, ...inputProps }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-semibold">
        <input
          {...inputProps}
          type="checkbox"
          aria-describedby={hint ? id : undefined}
          className="size-6 shrink-0 cursor-pointer accent-ink"
        />
        {label}
      </label>
      {hint && (
        <p id={id} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

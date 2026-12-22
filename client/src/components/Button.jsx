import { LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';

const shape =
  'relative inline-flex min-h-11 w-fit items-center justify-center rounded-desk border-2 px-5 py-1.5 text-center font-semibold no-underline';

const variants = {
  primary: 'border-ink bg-ink text-white hover:bg-ink/85',
  plain: 'border-ink bg-white text-ink hover:bg-grey',
  danger: 'border-ink bg-coral text-ink hover:bg-coral/80',
};

const disabledLook = 'border-muted bg-grey text-muted';

export function Button({ variant = 'primary', busy = false, disabled = false, children, ...props }) {
  const look = disabled && !busy ? disabledLook : variants[variant];
  return (
    <button
      type="button"
      {...props}
      className={`${shape} ${look}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {/* The label stays in place, unseen, so the button keeps its width and name. */}
      <span className={busy ? 'opacity-0' : undefined}>{children}</span>
      {busy && <LoaderCircle aria-hidden="true" size={20} className="absolute animate-spin" />}
    </button>
  );
}

export function ButtonLink({ variant = 'primary', ...props }) {
  return <Link {...props} className={`${shape} ${variants[variant]}`} />;
}

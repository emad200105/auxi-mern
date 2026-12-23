import { LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';

const shape =
  'relative inline-flex min-h-11 w-fit items-center justify-center rounded-desk border-2 border-ink py-1.5 text-center font-semibold no-underline';

const variants = {
  primary: 'bg-ink text-white hover:bg-ink/85',
  plain: 'bg-white text-ink hover:bg-grey',
  // The one thing on a page to do next.
  accent: 'bg-coral text-ink hover:bg-coral/80',
  yellow: 'bg-yellow text-ink hover:bg-yellow/80',
  sky: 'bg-sky text-ink hover:bg-sky/80',
  danger: 'bg-coral text-ink hover:bg-coral/80',
};

const disabledLook = 'border-dashed bg-grey text-ink';

// Room at the sides, unless the caller asks for its own.
const sides = (className) => (/(^| )px-/.test(className) ? '' : 'px-5');

export function Button({
  variant = 'primary',
  busy = false,
  disabled = false,
  className = '',
  onClick,
  children,
  ...props
}) {
  // A busy button is not `disabled`, because that would drop the keyboard focus.
  // Pressing Enter in a form clicks its submit button, so this stops that too.
  const press = (event) => {
    if (busy) event.preventDefault();
    else onClick?.(event);
  };

  return (
    <button
      type="button"
      {...props}
      onClick={press}
      disabled={disabled}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      className={`${shape} ${sides(className)} ${disabled ? disabledLook : variants[variant]} ${className}`}
    >
      {/* The label stays in place, unseen, so the button keeps its width and name. */}
      <span className={busy ? 'opacity-0' : undefined}>{children}</span>
      {busy && <LoaderCircle aria-hidden="true" size={20} className="absolute animate-spin" />}
    </button>
  );
}

export function ButtonLink({ variant = 'primary', className = '', ...props }) {
  return <Link {...props} className={`${shape} ${sides(className)} ${variants[variant]} ${className}`} />;
}

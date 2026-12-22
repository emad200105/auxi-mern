// A tidy desk: a lamp, a closed book and a mug, waiting for work.
export function EmptyDesk() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 260 170"
      fill="none"
      stroke="var(--color-ink)"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-full max-w-65"
    >
      <path d="M44 118V74l32-34" />
      <path
        d="M-8-10H8L20 14h-40z"
        transform="translate(82 40) rotate(-38)"
        fill="var(--color-yellow)"
      />
      <path d="M26 118a18 10 0 0 1 36 0z" fill="var(--color-white)" />
      <rect x="104" y="104" width="78" height="14" rx="2" fill="var(--color-coral)" />
      <rect x="112" y="92" width="64" height="12" rx="2" fill="var(--color-white)" />
      <path d="M204 90h24v22a6 6 0 0 1-6 6h-12a6 6 0 0 1-6-6z" fill="var(--color-white)" />
      <path d="M228 96h5a6 6 0 0 1 0 13h-5" />
      <rect x="6" y="118" width="248" height="12" rx="3" fill="var(--color-white)" />
      <path d="M28 130v34M232 130v34" />
    </svg>
  );
}

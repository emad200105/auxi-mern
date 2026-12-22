// A desk in use: a lamp, an open notebook, books, a mug and a window.
export function StudyDesk() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 440 300"
      fill="none"
      stroke="var(--color-ink)"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="w-full max-w-130"
    >
      {/* Window */}
      <rect x="236" y="8" width="136" height="104" rx="6" fill="var(--color-sky)" />
      <circle cx="338" cy="34" r="13" fill="var(--color-white)" />
      <path d="M304 8v104M236 60h136" />
      <path d="M226 112h156" />

      {/* Lamp */}
      <path d="M66 226V146l50-54" />
      <path
        d="M-13-14H13L32 24h-64z"
        transform="translate(124 86) rotate(-40)"
        fill="var(--color-coral)"
      />
      <path d="M38 226a28 14 0 0 1 56 0z" fill="var(--color-white)" />

      {/* Open notebook and pencil */}
      <path
        d="M126 226l14-42c20-8 40-7 54 3 14-10 34-11 54-3l14 42z"
        fill="var(--color-white)"
      />
      <path d="M194 187v39M154 198c9-3 18-3 26 0M150 211c10-3 20-3 30 0M208 198c8-3 17-3 26 0" />

      {/* Books */}
      <rect x="284" y="206" width="104" height="20" rx="3" fill="var(--color-coral)" />
      <rect x="294" y="188" width="88" height="18" rx="3" fill="var(--color-white)" />
      <rect x="288" y="168" width="82" height="20" rx="3" fill="var(--color-sky)" />
      <path d="M304 206v20M306 168v20" />

      {/* Mug on the books */}
      <path d="M312 138h30v24a6 6 0 0 1-6 6h-18a6 6 0 0 1-6-6z" fill="var(--color-white)" />
      <path d="M342 145h5a7 7 0 0 1 0 15h-5" />

      {/* Desk */}
      <rect x="8" y="226" width="424" height="16" rx="4" fill="var(--color-white)" />
      <path d="M40 242v54M400 242v54" />
    </svg>
  );
}

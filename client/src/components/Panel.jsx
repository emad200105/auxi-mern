import { useId } from 'react';

export function Panel({ title, children }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-3.5 rounded-desk border-2 border-ink bg-white p-4 desk:p-5.5"
    >
      <h2 id={titleId} className="text-lg leading-tight font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

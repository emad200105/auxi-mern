// A card as it would lie on the desk. The only thing in Auxi with a shadow.
export function Flashcard({ label, className = '', children }) {
  return (
    <div
      className={`flex min-w-0 flex-col gap-4 rounded-desk border-2 border-ink bg-white p-5 shadow-[6px_6px_0_var(--color-ink)] ${className}`}
    >
      <p className="text-sm wrap-anywhere">{label}</p>
      {children}
    </div>
  );
}

// A few options of which one is always chosen, shown side by side.
export function Choice({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-11 rounded-desk border-2 border-ink px-4 font-semibold ${
            option.value === value ? 'bg-ink text-white' : 'bg-white hover:bg-grey'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

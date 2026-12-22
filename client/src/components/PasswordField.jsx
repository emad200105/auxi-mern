import { useState } from 'react';
import { Field } from './Field.jsx';

export function PasswordField({ label = 'Password', ...props }) {
  const [shown, setShown] = useState(false);

  return (
    <div className="relative">
      <Field
        {...props}
        label={label}
        type={shown ? 'text' : 'password'}
        // For when the password is shown, and so is ordinary text to the browser.
        autoCapitalize="none"
        spellCheck={false}
      />
      {/* Beside the label, but after the input, so Tab reaches the input first. */}
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="absolute -top-3.5 right-0 flex min-h-11 items-end rounded-desk px-1 pb-2 text-sm font-medium underline underline-offset-3 hover:bg-grey"
      >
        {shown ? 'Hide' : 'Show'} {label.toLowerCase()}
      </button>
    </div>
  );
}

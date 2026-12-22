import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

// What every form that saves to the server has in common. `send(values)` does the
// request. It may return the values the form should show once they are saved.
export function useForm({ initialValues, send }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  // The last attempt: { done: true }, or { message } if it failed. The message is
  // null when the errors are shown at the fields.
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const { mutateAsync } = useMutation({ mutationFn: send });

  // Runs after each attempt, not while typing.
  useEffect(() => {
    if (result) formRef.current.querySelector('[aria-invalid="true"]')?.focus();
  }, [result]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(null);
    setErrors({});
    try {
      const saved = await mutateAsync(values);
      // Leaves alone what was typed while the request was running.
      if (saved) setValues((current) => (current === values ? saved : current));
      setResult({ done: true });
    } catch (error) {
      const fieldErrors = Object.entries(error.fields ?? {}).filter(([name]) => name in values);
      setErrors(Object.fromEntries(fieldErrors));
      setResult({ message: fieldErrors.length > 0 ? null : error.message });
    } finally {
      setBusy(false);
    }
  }

  function change({ target: { name, value } }) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    // "Saved" is no longer true once something is edited.
    setResult((current) => (current?.done ? null : current));
  }

  return {
    values,
    busy,
    result,
    formProps: { ref: formRef, onSubmit: submit, noValidate: true },
    fieldProps: (name) => ({ name, value: values[name], error: errors[name], onChange: change }),
  };
}

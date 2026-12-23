import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

// What every form that saves to the server has in common. `send(values)` does the
// request. It may return { done, values }: a text that says it worked, and the values
// the form should show from then on. Both are skipped if the person kept typing, unless
// it also returns { always: true }.
export function useForm({ initialValues, send }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  // The last attempt: { done } if it worked, or { message } if it failed. The message is
  // null when the errors are shown at the fields.
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);
  const editedWhileBusy = useRef(false);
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
    editedWhileBusy.current = false;
    try {
      const { done, values: nextValues, always } = (await mutateAsync(values)) ?? {};
      // What was typed meanwhile is not saved, so it stays and is not called saved.
      if (always || !editedWhileBusy.current) {
        if (nextValues) setValues(nextValues);
        setResult({ done });
      }
    } catch (error) {
      const fieldErrors = Object.entries(error.fields ?? {}).filter(([name]) => name in values);
      setErrors(Object.fromEntries(fieldErrors));
      setResult({ message: fieldErrors.length > 0 ? null : error.message });
    } finally {
      setBusy(false);
    }
  }

  function change({ target: { name, type, checked, value: text } }) {
    const value = type === 'checkbox' ? checked : text;
    editedWhileBusy.current = true;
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
    checkProps: (name) => ({ name, checked: values[name], onChange: change }),
    fieldProps: (name) => ({ name, value: values[name], error: errors[name], onChange: change }),
  };
}

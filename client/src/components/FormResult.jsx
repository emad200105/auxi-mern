import { StatusMessage } from './StatusMessage.jsx';

// How the last attempt went: `result` has a `message` if it failed, or a `done` text.
// Belongs right above the form's submit button.
export function FormResult({ result }) {
  if (result?.message) return <StatusMessage kind="error">{result.message}</StatusMessage>;
  if (result?.done) return <StatusMessage kind="success">{result.done}</StatusMessage>;
  return null;
}

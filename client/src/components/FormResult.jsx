import { StatusMessage } from './StatusMessage.jsx';

// How the last attempt went. Belongs right above the form's submit button.
export function FormResult({ result, done }) {
  if (result?.message) return <StatusMessage kind="error">{result.message}</StatusMessage>;
  if (result?.done && done) return <StatusMessage kind="success">{done}</StatusMessage>;
  return null;
}

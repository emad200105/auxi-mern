import { StatusMessage } from './StatusMessage.jsx';

// Shows a query: `children(data)` once there is something to show, and until then that
// it is loading or what went wrong. Data that is already there stays when a later
// refresh fails.
export function Loaded({ query, loading, children }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error && !query.isFetching) {
    return (
      <StatusMessage kind="error" onRetry={query.refetch}>
        {query.error.message}
      </StatusMessage>
    );
  }
  return <StatusMessage kind="loading">{loading}</StatusMessage>;
}

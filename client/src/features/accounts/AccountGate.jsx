import { StatusMessage } from '../../components/StatusMessage.jsx';
import { useAccount } from './useAccount.js';

// Shows the app only once it is known whether someone is logged in.
export function AccountGate({ children }) {
  const { isLoading, error, retry } = useAccount();
  if (!isLoading && !error) return children;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-120 flex-col justify-center gap-4 p-4">
      <h1 className="px-4 text-[28px] leading-tight font-extrabold">Auxi</h1>
      {isLoading ? (
        <StatusMessage kind="loading">Opening Auxi…</StatusMessage>
      ) : (
        <StatusMessage kind="error" onRetry={retry}>
          {error.message}
        </StatusMessage>
      )}
    </main>
  );
}

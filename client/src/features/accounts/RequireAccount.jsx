import { Navigate, Outlet, useLocation } from 'react-router';
import { AppShell } from '../../layout/AppShell.jsx';
import { useAccount } from './useAccount.js';

// Around every page that needs a login.
export function RequireAccount() {
  const { account, notice, onPurpose } = useAccount();
  const { pathname, search, hash } = useLocation();

  if (!account) {
    // Whoever logs in after someone left on purpose starts at Home.
    const from = onPurpose ? undefined : pathname + search + hash;
    return <Navigate to="/login" replace state={{ from, notice }} />;
  }

  return (
    // The key starts every page afresh if another tab logged in as someone else.
    <AppShell key={account.id} account={account}>
      <Outlet />
    </AppShell>
  );
}

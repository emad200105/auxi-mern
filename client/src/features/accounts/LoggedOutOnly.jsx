import { Navigate, Outlet, useLocation } from 'react-router';
import { returnAddress } from './returnAddress.js';
import { useAccount } from './useAccount.js';

// Around login and registration. Logging in makes this lead on to the app.
export function LoggedOutOnly() {
  const { account } = useAccount();
  const { state } = useLocation();
  // A new demo has nothing at an old address.
  const address = account?.demoEndsAt ? '/' : returnAddress(state?.from);
  if (account) return <Navigate to={address} replace />;
  return <Outlet />;
}

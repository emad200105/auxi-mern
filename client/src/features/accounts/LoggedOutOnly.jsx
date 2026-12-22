import { Navigate, Outlet, useLocation } from 'react-router';
import { returnAddress } from './returnAddress.js';
import { useAccount } from './useAccount.js';

// Around login and registration. Logging in makes this lead on to the app.
export function LoggedOutOnly() {
  const { account } = useAccount();
  const { state } = useLocation();
  if (account) return <Navigate to={returnAddress(state?.from)} replace />;
  return <Outlet />;
}

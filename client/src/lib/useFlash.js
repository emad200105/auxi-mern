import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

// A message from the page before this one, sent with navigate(to, { state: { flash } }).
// It is taken out of the browser's history at once, so it is not said again after Back or
// a reload.
export function useFlash() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const [flash] = useState(state?.flash);
  useEffect(() => {
    if (state?.flash) navigate(pathname + search, { replace: true, state: null });
  }, [state, pathname, search, navigate]);
  return flash;
}

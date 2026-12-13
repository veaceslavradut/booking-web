import { Navigate, Outlet, useLocation } from 'react-router';
import { LoadingState } from '../../../components/PageState';
import { safeRedirectPath } from '../../../lib/redirect';
import { useAuth } from '../authContext';
import { homePathFor } from '../types';

/**
 * Sign-in and registration pages. Once a user is signed in (including right after submitting
 * the form) this sends them to the page they came from, or to their role's home page.
 */
export function GuestOnly() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <LoadingState />;
  if (auth.user) {
    const state: unknown = location.state;
    const from = typeof state === 'object' && state !== null && 'from' in state ? state.from : null;
    return <Navigate to={safeRedirectPath(from, homePathFor(auth.user.role))} replace />;
  }
  return <Outlet />;
}

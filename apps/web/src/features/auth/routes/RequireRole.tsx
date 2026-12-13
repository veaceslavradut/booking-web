import { Navigate, Outlet, useLocation } from 'react-router';
import { ErrorState, LoadingState } from '../../../components/PageState';
import { useAuth } from '../authContext';
import type { Role } from '../types';

interface RequireRoleProps {
  roles: readonly Role[];
}

/** Renders child routes only for signed-in users with one of `roles`. */
export function RequireRole({ roles }: RequireRoleProps) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') return <LoadingState label="Checking your session…" />;
  if (auth.status === 'error') {
    return (
      <ErrorState
        title="We could not check your session"
        message={auth.error.message}
        onRetry={auth.retry}
      />
    );
  }
  if (!auth.user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  if (!roles.includes(auth.user.role)) {
    return (
      <ErrorState title="Access denied" message="Your account does not have access to this page." />
    );
  }
  return <Outlet />;
}

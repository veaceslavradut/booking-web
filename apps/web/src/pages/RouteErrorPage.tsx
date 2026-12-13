import { isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from '../components/PageState';
import { NotFoundPage } from './NotFoundPage';

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <ErrorState
      message="An unexpected error occurred. Reload the page to try again."
      onRetry={() => {
        window.location.reload();
      }}
    />
  );
}

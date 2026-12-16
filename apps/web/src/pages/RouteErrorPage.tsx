import { isRouteErrorResponse, useRouteError } from 'react-router';
import { ErrorState } from '../components/PageState';
import { isChunkLoadError } from '../lib/chunkErrors';
import { NotFoundPage } from './NotFoundPage';

const reload = () => {
  window.location.reload();
};

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  if (isChunkLoadError(error)) {
    return (
      <ErrorState
        title="A new version is available"
        message="This page changed since you opened the app. Reload to get the latest version."
        onRetry={reload}
      />
    );
  }
  return (
    <ErrorState
      message="An unexpected error occurred. Reload the page to try again."
      onRetry={reload}
    />
  );
}

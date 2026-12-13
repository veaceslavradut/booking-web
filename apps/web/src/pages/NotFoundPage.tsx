import { Link } from 'react-router';
import { EmptyState } from '../components/PageState';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Page not found"
      message="The page you are looking for does not exist or has moved."
      action={<Link to="/">Back to services</Link>}
    />
  );
}

import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { ServicesQuery } from '../api';

/** Bookable services for the public catalog. */
export function useServices() {
  const [{ data, fetching, error }, reexecute] = useQuery({ query: ServicesQuery });

  const retry = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    services: data?.services.items ?? [],
    loading: fetching && !data,
    error: error ? toAppError(error) : null,
    retry,
  };
}

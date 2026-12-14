import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { AdminServiceQuery } from '../api';

/** One service for the editor; `id` null means a new service and loads nothing. */
export function useAdminService(id: string | null) {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: AdminServiceQuery,
    variables: { id: id ?? '' },
    pause: id === null,
    requestPolicy: 'network-only',
  });

  const retry = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    service: data?.service ?? null,
    loading: id !== null && fetching,
    error: error && !fetching ? toAppError(error) : null,
    retry,
  };
}

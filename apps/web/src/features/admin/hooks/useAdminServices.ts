import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { ADMIN_LIST_SIZE, AdminServicesQuery } from '../api';

/** Every service, inactive ones included (ADMIN). */
export function useAdminServices() {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: AdminServicesQuery,
    variables: { size: ADMIN_LIST_SIZE },
    requestPolicy: 'cache-and-network',
  });

  const refresh = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    services: data?.services.items ?? [],
    total: data?.services.pageInfo.totalElements ?? 0,
    loading: fetching && !data,
    error: error && !fetching ? toAppError(error) : null,
    refresh,
  };
}

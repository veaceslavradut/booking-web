import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { ADMIN_LIST_SIZE, AdminStaffListQuery, AdminStaffMemberQuery } from '../api';

/** Every staff member, inactive ones included (ADMIN). */
export function useAdminStaffList() {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: AdminStaffListQuery,
    variables: { size: ADMIN_LIST_SIZE },
    requestPolicy: 'cache-and-network',
  });

  const refresh = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    staff: data?.staff.items ?? [],
    total: data?.staff.pageInfo.totalElements ?? 0,
    loading: fetching && !data,
    error: error && !fetching ? toAppError(error) : null,
    refresh,
  };
}

/** One staff member with services and working hours, for the editor. */
export function useAdminStaffMember(id: string) {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: AdminStaffMemberQuery,
    variables: { id },
    requestPolicy: 'network-only',
  });

  const retry = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    member: data?.staffMember ?? null,
    loading: fetching && !data,
    error: error && !fetching ? toAppError(error) : null,
    retry,
  };
}

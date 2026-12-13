import { useCallback, useMemo } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { BookingStaffQuery } from '../api';

/** Staff members who provide the service, for the specialist choice. */
export function useBookingStaff(serviceId: string | null) {
  const [{ data, fetching, error }, reexecute] = useQuery({ query: BookingStaffQuery });

  const staff = useMemo(
    () =>
      serviceId
        ? (data?.staff.items ?? [])
            .filter((member) => member.services.some((service) => service.id === serviceId))
            .map(({ id, fullName }) => ({ id, fullName }))
        : [],
    [data, serviceId],
  );

  const retry = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return { staff, loading: fetching && !data, error: error ? toAppError(error) : null, retry };
}

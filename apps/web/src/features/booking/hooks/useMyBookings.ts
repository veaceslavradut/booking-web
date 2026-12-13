import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { MyBookingsQuery } from '../api';

/** booking-api pages at most 100 items; that covers a customer's history in this app. */
export const MY_BOOKINGS_LIMIT = 100;

export function useMyBookings() {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: MyBookingsQuery,
    variables: { size: MY_BOOKINGS_LIMIT },
    requestPolicy: 'cache-and-network',
  });

  const refresh = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    bookings: data?.myBookings.items ?? [],
    total: data?.myBookings.pageInfo.totalElements ?? 0,
    loading: fetching && !data,
    error: error ? toAppError(error) : null,
    refresh,
  };
}

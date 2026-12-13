import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { BookingCalendarQuery } from '../api';

/**
 * The salon's calendar. Availability dates are days of the business calendar, so the date
 * picker starts from the business "today", which can differ from the browser's.
 */
export function useBookingCalendar() {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: BookingCalendarQuery,
    // "today" moves at midnight; refresh it whenever the page mounts.
    requestPolicy: 'cache-and-network',
  });

  const retry = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    calendar: data?.bookingCalendar ?? null,
    loading: fetching && !data,
    // urql keeps the previous error while a retry runs; show it only once settled.
    error: error && !fetching ? toAppError(error) : null,
    retry,
  };
}

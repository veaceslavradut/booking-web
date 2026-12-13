import { useCallback } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { StaffScheduleQuery } from '../api';

/** The signed-in staff member's bookings between two business days (inclusive). */
export function useStaffSchedule(range: { from: string; to: string } | null) {
  const [{ data, fetching, error, operation }, reexecute] = useQuery({
    query: StaffScheduleQuery,
    variables: range ?? { from: '', to: '' },
    pause: !range,
    requestPolicy: 'cache-and-network',
  });

  const refresh = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  // urql keeps the previous result while new variables load: never show last week's
  // bookings under this week's headings.
  const current =
    range !== null &&
    operation?.variables.from === range.from &&
    operation.variables.to === range.to;
  const bookings = current ? data?.myStaffSchedule : undefined;

  return {
    bookings: bookings ?? [],
    loading: range !== null && (fetching || !current) && !bookings,
    // urql also keeps the previous error during a retry; show it only once settled.
    error: error && current && !fetching ? toAppError(error) : null,
    refresh,
  };
}

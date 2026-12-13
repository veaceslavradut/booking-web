import { useCallback } from 'react';
import { useQuery } from 'urql';
import { browserTimeZone } from '../../../lib/dates';
import { toAppError } from '../../../lib/errors';
import { AvailabilityQuery } from '../api';
import { ANY_STAFF } from '../types';

interface AvailabilityParams {
  serviceId: string | null;
  /** A staff id or ANY_STAFF. */
  staffId: string;
  /** "YYYY-MM-DD"; null until the business calendar is known. */
  date: string | null;
}

/** Free slots for the chosen service, specialist and day, with times in the browser's zone. */
export function useAvailability({ serviceId, staffId, date }: AvailabilityParams) {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: AvailabilityQuery,
    variables: {
      serviceId: serviceId ?? '',
      staffId: staffId === ANY_STAFF ? null : staffId,
      date: date ?? '',
      timeZone: browserTimeZone(),
    },
    pause: !serviceId || !date,
    // Slots change as other customers book; never show a stale list.
    requestPolicy: 'cache-and-network',
  });

  const refresh = useCallback(() => {
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    availability: data?.availability ?? null,
    loading: fetching && !data,
    error: error ? toAppError(error) : null,
    refresh,
  };
}

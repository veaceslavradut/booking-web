import { useCallback, useEffect, useState } from 'react';
import { useQuery } from 'urql';
import { toAppError } from '../../../lib/errors';
import { BookingQuery } from '../api';

interface UseBookingOptions {
  /**
   * Re-fetch while the booking awaits payment. Stripe reports payments by webhook, so the
   * booking may still be PENDING_PAYMENT for a few seconds after the customer returns.
   */
  pollWhilePending?: boolean;
  pollIntervalMs?: number;
  maxPolls?: number;
}

export function useBooking(
  id: string | null,
  { pollWhilePending = false, pollIntervalMs = 2000, maxPolls = 15 }: UseBookingOptions = {},
) {
  const [{ data, fetching, error }, reexecute] = useQuery({
    query: BookingQuery,
    variables: { id: id ?? '' },
    pause: !id,
    requestPolicy: 'cache-and-network',
  });
  const [polls, setPolls] = useState(0);
  const booking = data?.booking ?? null;
  const pending = booking?.status === 'PENDING_PAYMENT';
  const polling = pollWhilePending && pending && polls < maxPolls;

  useEffect(() => {
    if (!polling || fetching) return;
    const timer = window.setTimeout(() => {
      setPolls((count) => count + 1);
      reexecute({ requestPolicy: 'network-only' });
    }, pollIntervalMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [polling, fetching, pollIntervalMs, reexecute]);

  const retry = useCallback(() => {
    setPolls(0);
    reexecute({ requestPolicy: 'network-only' });
  }, [reexecute]);

  return {
    booking,
    loading: fetching && !data,
    error: error ? toAppError(error) : null,
    /** Still waiting for the payment to be reported. */
    polling,
    retry,
  };
}

import { useCallback } from 'react';
import { useMutation } from 'urql';
import { toAppError, type AppError } from '../../../lib/errors';
import { CancelBookingMutation } from '../api';
import type { Booking } from '../types';

export type CancelResult = { booking: Booking; error: null } | { booking: null; error: AppError };

export function useCancelBooking() {
  const [{ fetching }, execute] = useMutation(CancelBookingMutation);

  const cancelBooking = useCallback(
    async (id: string): Promise<CancelResult> => {
      // urql's document cache re-runs queries that returned a Booking; callers can also apply
      // the returned booking right away instead of waiting for that refetch.
      const result = await execute({ id });
      if (result.data) return { booking: result.data.cancelBooking, error: null };
      return { booking: null, error: toAppError(result.error) };
    },
    [execute],
  );

  return { cancelBooking, cancelling: fetching };
}

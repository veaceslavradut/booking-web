import { useCallback } from 'react';
import { useMutation } from 'urql';
import { toAppError, type AppError } from '../../../lib/errors';
import { CreateBookingMutation } from '../api';
import type { Booking } from '../types';

export type CreateBookingResult =
  { booking: Booking; error: null } | { booking: null; error: AppError };

export function useCreateBooking() {
  const [{ fetching }, execute] = useMutation(CreateBookingMutation);

  const createBooking = useCallback(
    async (input: {
      serviceId: string;
      staffId: string;
      startAt: string;
    }): Promise<CreateBookingResult> => {
      const result = await execute({ input });
      if (result.data) return { booking: result.data.createBooking, error: null };
      return { booking: null, error: toAppError(result.error) };
    },
    [execute],
  );

  return { createBooking, creating: fetching };
}

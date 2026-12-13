import { useCallback } from 'react';
import { useMutation } from 'urql';
import type { StartCheckoutMutation as StartCheckoutResult } from '../../../gql/graphql';
import { toAppError, type AppError } from '../../../lib/errors';
import { CompleteFakePaymentMutation, StartCheckoutMutation } from '../api';
import type { Booking } from '../types';

export type Checkout = StartCheckoutResult['startCheckout'];

type Result<T> = { data: T; error: null } | { data: null; error: AppError };

/** Opens a checkout for a booking and, with the demo provider, pays it. */
export function useCheckout(bookingId: string) {
  const [startState, executeStart] = useMutation(StartCheckoutMutation);
  const [payState, executePay] = useMutation(CompleteFakePaymentMutation);

  const startCheckout = useCallback(async (): Promise<Result<Checkout>> => {
    const result = await executeStart({ bookingId });
    if (result.data) return { data: result.data.startCheckout, error: null };
    return { data: null, error: toAppError(result.error) };
  }, [bookingId, executeStart]);

  const payWithFakeProvider = useCallback(async (): Promise<Result<Booking>> => {
    const result = await executePay({ bookingId });
    if (result.data) return { data: result.data.completeFakePayment, error: null };
    return { data: null, error: toAppError(result.error) };
  }, [bookingId, executePay]);

  return {
    startCheckout,
    payWithFakeProvider,
    starting: startState.fetching,
    paying: payState.fetching,
  };
}

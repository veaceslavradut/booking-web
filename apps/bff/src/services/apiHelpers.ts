import type { BookingApi } from '../clients/bookingApi/client.js';
import { BookingApiError } from '../clients/bookingApi/errors.js';

/**
 * booking-api answers 401 to a stale token even on public endpoints. The client has already
 * cleared the cookie by then, so public reads are retried once without the token.
 */
export async function withPublicFallback<T>(
  read: (api: BookingApi) => Promise<T>,
  api: BookingApi,
  anonymousApi: BookingApi | undefined,
): Promise<T> {
  try {
    return await read(api);
  } catch (error) {
    if (anonymousApi && error instanceof BookingApiError && error.status === 401) {
      return read(anonymousApi);
    }
    throw error;
  }
}

export async function nullIfNotFound<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof BookingApiError && error.status === 404) return null;
    throw error;
  }
}

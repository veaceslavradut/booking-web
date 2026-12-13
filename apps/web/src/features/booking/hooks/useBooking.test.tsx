import { act, renderHook, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import type { ReactNode } from 'react';
import { Provider } from 'urql';
import { describe, expect, it } from 'vitest';
import { createUrqlClient } from '../../../app/urqlClient';
import { api, bookingFixture, GRAPHQL_URL } from '../../../test/handlers';
import { server } from '../../../test/server';
import { BookingQuery } from '../api';
import { useBooking } from './useBooking';

function wrapper({ children }: { children: ReactNode }) {
  const client = createUrqlClient({ url: GRAPHQL_URL, onUnauthenticated: () => undefined });
  return <Provider value={client}>{children}</Provider>;
}

describe('useBooking', () => {
  it('polls a pending booking a limited number of times, and again after retry', async () => {
    let calls = 0;
    server.use(
      api.query(BookingQuery, () => {
        calls += 1;
        return HttpResponse.json({ data: { booking: bookingFixture() } });
      }),
    );

    const { result } = renderHook(
      () => useBooking('7', { pollWhilePending: true, pollIntervalMs: 10, maxPolls: 2 }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.booking?.status).toBe('PENDING_PAYMENT');
    });
    await waitFor(() => {
      expect(result.current.polling).toBe(false);
    });
    expect(calls).toBe(3);

    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(calls).toBe(6);
    });
    await waitFor(() => {
      expect(result.current.polling).toBe(false);
    });
  });

  it('stops polling once the booking is confirmed', async () => {
    let calls = 0;
    server.use(
      api.query(BookingQuery, () => {
        calls += 1;
        const booking =
          calls < 2
            ? bookingFixture()
            : bookingFixture({ status: 'CONFIRMED', paymentDeadline: null });
        return HttpResponse.json({ data: { booking } });
      }),
    );

    const { result } = renderHook(
      () => useBooking('7', { pollWhilePending: true, pollIntervalMs: 10, maxPolls: 10 }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.booking?.status).toBe('CONFIRMED');
    });
    expect(result.current.polling).toBe(false);
    expect(calls).toBe(2);
  });
});

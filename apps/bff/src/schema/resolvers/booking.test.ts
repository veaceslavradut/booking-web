import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import type { BookingApi } from '../../clients/bookingApi/client.js';
import {
  availabilityDto,
  bookingDto,
  checkoutDto,
  httpFailure,
  staffDto,
  stubBookingApiFactory,
} from '../../testing/bookingApiStub.js';

async function execute(api: Partial<BookingApi>, query: string, variables?: object) {
  const { factory } = stubBookingApiFactory(() => api);
  const yoga = createApp({
    env: {
      allowedOrigins: [],
      sessionCookie: { name: 'booking_session', secure: false },
      trustProxy: false,
      graphiql: false,
      nodeEnv: 'test',
      logLevel: 'silent',
    },
    logger: pino({ level: 'silent' }),
    bookingApi: factory,
  });
  const response = await yoga.fetch('http://bff.test/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  return (await response.json()) as {
    data?: Record<string, unknown> | null;
    errors?: { message: string; extensions?: Record<string, unknown> }[];
  };
}

describe('booking resolvers', () => {
  it('returns availability for one staff member', async () => {
    const result = await execute(
      {
        getStaff: () => Promise.resolve(staffDto()),
        getAvailability: () => Promise.resolve(availabilityDto()),
      },
      `query ($date: LocalDate!) {
        availability(serviceId: "1", staffId: "1", date: $date) {
          date timeZone durationMinutes slots { start staff { fullName } }
        }
      }`,
      { date: '2026-12-14' },
    );

    expect(result).toEqual({
      data: {
        availability: {
          date: '2026-12-14',
          timeZone: 'Europe/Chisinau',
          durationMinutes: 45,
          slots: [
            { start: '2026-12-14T09:00:00+02:00', staff: { fullName: 'Anna Novak' } },
            { start: '2026-12-14T09:15:00+02:00', staff: { fullName: 'Anna Novak' } },
          ],
        },
      },
    });
  });

  it('rejects an invalid date before calling booking-api', async () => {
    const getAvailability = vi.fn();
    const result = await execute(
      { getAvailability },
      `query { availability(serviceId: "1", date: "2026-02-30") { date } }`,
    );

    expect(result.errors?.[0]?.message).toMatch(/real calendar date/);
    expect(getAvailability).not.toHaveBeenCalled();
  });

  it('maps a taken slot to CONFLICT', async () => {
    const result = await execute(
      { createBooking: () => Promise.reject(httpFailure(409, 'The slot is already taken')) },
      `mutation {
        createBooking(input: { serviceId: "1", staffId: "1", startAt: "2026-12-14T09:00:00+02:00" }) { id }
      }`,
    );

    expect(result.errors?.[0]).toMatchObject({
      message: 'The slot is already taken',
      extensions: { code: 'CONFLICT' },
    });
  });

  it('creates a booking, opens a checkout and pays it with the fake provider', async () => {
    const api: Partial<BookingApi> = {
      createBooking: () => Promise.resolve(bookingDto()),
      startCheckout: () => Promise.resolve(checkoutDto()),
      completeFakeCheckout: () => Promise.resolve(checkoutDto({ status: 'SUCCEEDED' })),
      getBooking: () =>
        Promise.resolve(
          bookingDto({ status: 'CONFIRMED', paymentDeadline: null as unknown as string }),
        ),
    };

    const created = await execute(
      api,
      `mutation {
        createBooking(input: { serviceId: "1", staffId: "1", startAt: "2026-12-14T09:00:00+02:00" }) {
          id status price currency paymentDeadline service { name } staff { fullName }
        }
      }`,
    );
    const checkout = await execute(
      api,
      `mutation { startCheckout(bookingId: "7") { provider checkoutUrl amount } }`,
    );
    const paid = await execute(
      api,
      `mutation { completeFakePayment(bookingId: "7") { id status paymentDeadline } }`,
    );

    expect(created.data).toEqual({
      createBooking: {
        id: '7',
        status: 'PENDING_PAYMENT',
        price: '30.00',
        currency: 'EUR',
        paymentDeadline: '2026-12-13T14:40:00Z',
        service: { name: 'Haircut' },
        staff: { fullName: 'Anna Novak' },
      },
    });
    expect(checkout.data).toEqual({
      startCheckout: { provider: 'FAKE', checkoutUrl: null, amount: '30.00' },
    });
    expect(paid.data).toEqual({
      completeFakePayment: { id: '7', status: 'CONFIRMED', paymentDeadline: null },
    });
  });

  it('lists my bookings and cancels one, mapping a late cancel to CONFLICT', async () => {
    const listMyBookings = vi.fn(() =>
      Promise.resolve({
        content: [bookingDto()],
        page: 0,
        size: 50,
        totalElements: 1,
        totalPages: 1,
      }),
    );
    const listed = await execute(
      { listMyBookings },
      `query { myBookings(size: 50) { items { id status } pageInfo { totalElements } } }`,
    );
    const cancelled = await execute(
      {
        cancelBooking: () =>
          Promise.reject(
            httpFailure(409, 'The booking has already started and cannot be cancelled'),
          ),
      },
      `mutation { cancelBooking(id: "7") { id } }`,
    );

    expect(listed.data).toEqual({
      myBookings: {
        items: [{ id: '7', status: 'PENDING_PAYMENT' }],
        pageInfo: { totalElements: 1 },
      },
    });
    expect(listMyBookings).toHaveBeenCalledWith({ page: 0, size: 50 });
    expect(cancelled.errors?.[0]).toMatchObject({
      message: 'The booking has already started and cannot be cancelled',
      extensions: { code: 'CONFLICT' },
    });
  });

  it('returns the staff schedule with customers, and NOT_FOUND for unlinked accounts', async () => {
    const schedule = await execute(
      { myStaffSchedule: () => Promise.resolve([bookingDto({ status: 'CONFIRMED' })]) },
      `query { myStaffSchedule(from: "2026-12-14", to: "2026-12-20") { id status customer { fullName } } }`,
    );
    const unlinked = await execute(
      {
        myStaffSchedule: () =>
          Promise.reject(httpFailure(404, 'Staff member for user 9 not found')),
      },
      `query { myStaffSchedule(from: "2026-12-14", to: "2026-12-20") { id } }`,
    );

    expect(schedule.data).toEqual({
      myStaffSchedule: [{ id: '7', status: 'CONFIRMED', customer: { fullName: 'Demo Customer' } }],
    });
    expect(unlinked.errors?.[0]?.extensions).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('returns null for a booking that does not exist', async () => {
    const result = await execute(
      { getBooking: () => Promise.reject(httpFailure(404)) },
      `query { booking(id: "9") { id } }`,
    );

    expect(result).toEqual({ data: { booking: null } });
  });
});

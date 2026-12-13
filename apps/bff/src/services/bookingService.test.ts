import { describe, expect, it, vi } from 'vitest';
import {
  availabilityDto,
  bookingDto,
  checkoutDto,
  httpFailure,
  staffDto,
  stubBookingApi,
} from '../testing/bookingApiStub.js';
import { createBookingService, fakeSessionId, PaymentProviderError } from './bookingService.js';
import { createBusinessZoneCache } from './businessCalendar.js';
import { InvalidInputError } from './errors.js';

const page = <T>(content: T[]) => ({
  content,
  page: 0,
  size: 100,
  totalElements: content.length,
  totalPages: 1,
});

describe('booking service', () => {
  describe('availability', () => {
    it('returns the slots of the chosen staff member with their name', async () => {
      const getAvailability = vi.fn(() => Promise.resolve(availabilityDto()));
      const getStaff = vi.fn(() => Promise.resolve(staffDto()));
      const bookings = createBookingService(stubBookingApi({ getAvailability, getStaff }));

      const result = await bookings.availability({
        serviceId: '1',
        staffId: '1',
        date: '2026-12-14',
        timeZone: 'Europe/Berlin',
      });

      expect(getAvailability).toHaveBeenCalledWith({
        serviceId: 1,
        staffId: 1,
        date: '2026-12-14',
        timeZone: 'Europe/Berlin',
      });
      expect(result).toEqual({
        date: '2026-12-14',
        timeZone: 'Europe/Chisinau',
        businessTimeZone: 'Europe/Chisinau',
        durationMinutes: 45,
        slots: [
          {
            start: '2026-12-14T09:00:00+02:00',
            end: '2026-12-14T09:45:00+02:00',
            staff: { id: '1', fullName: 'Anna Novak' },
          },
          {
            start: '2026-12-14T09:15:00+02:00',
            end: '2026-12-14T10:00:00+02:00',
            staff: { id: '1', fullName: 'Anna Novak' },
          },
        ],
      });
    });

    it('merges the slots of everyone who provides the service when no staff is chosen', async () => {
      const listStaff = vi.fn(() =>
        Promise.resolve(
          page([
            staffDto({ id: 1, fullName: 'Anna Novak' }),
            staffDto({ id: 2, fullName: 'Lena Park' }),
            staffDto({ id: 3, fullName: 'Max Colorist', services: [] }),
          ]),
        ),
      );
      const getAvailability = vi.fn(({ staffId }: { staffId: number }) =>
        Promise.resolve(
          availabilityDto({
            staffId,
            slots:
              staffId === 1
                ? [{ start: '2026-12-14T10:00:00+02:00', end: '2026-12-14T10:45:00+02:00' }]
                : [
                    // Same instant as Anna's 10:00, written in UTC: shown once.
                    { start: '2026-12-14T08:00:00Z', end: '2026-12-14T08:45:00Z' },
                    { start: '2026-12-14T09:00:00+02:00', end: '2026-12-14T09:45:00+02:00' },
                  ],
          }),
        ),
      );
      const bookings = createBookingService(stubBookingApi({ listStaff, getAvailability }));

      const result = await bookings.availability({ serviceId: '1', date: '2026-12-14' });

      expect(listStaff).toHaveBeenCalledWith({ includeInactive: false, page: 0, size: 100 });
      expect(getAvailability).toHaveBeenCalledTimes(2);
      expect(result.slots.map((slot) => [slot.start, slot.staff.fullName])).toEqual([
        ['2026-12-14T09:00:00+02:00', 'Lena Park'],
        ['2026-12-14T10:00:00+02:00', 'Anna Novak'],
      ]);
    });

    it('skips staff members who drop out between the list and their slots', async () => {
      const listStaff = vi.fn(() =>
        Promise.resolve(page([staffDto({ id: 1 }), staffDto({ id: 2, fullName: 'Lena Park' })])),
      );
      const getAvailability = vi.fn(({ staffId }: { staffId: number }) =>
        staffId === 1 ? Promise.reject(httpFailure(404)) : Promise.resolve(availabilityDto()),
      );
      const bookings = createBookingService(stubBookingApi({ listStaff, getAvailability }));

      const result = await bookings.availability({ serviceId: '1', date: '2026-12-14' });

      expect(result.slots.map((slot) => slot.staff.fullName)).toEqual(['Lena Park', 'Lena Park']);
    });

    it('fails on other errors, and on any error of a chosen staff member', async () => {
      const listStaff = vi.fn(() =>
        Promise.resolve(page([staffDto({ id: 1 }), staffDto({ id: 2 })])),
      );
      const getAvailability = vi.fn(({ staffId }: { staffId: number }) =>
        staffId === 1 ? Promise.reject(httpFailure(503)) : Promise.resolve(availabilityDto()),
      );
      const bookings = createBookingService(
        stubBookingApi({
          listStaff,
          getAvailability,
          getStaff: () => Promise.resolve(staffDto()),
        }),
      );

      await expect(
        bookings.availability({ serviceId: '1', date: '2026-12-14' }),
      ).rejects.toMatchObject({
        status: 503,
      });
      getAvailability.mockImplementation(() => Promise.reject(httpFailure(400, 'outside horizon')));
      await expect(
        bookings.availability({ serviceId: '1', staffId: '1', date: '2026-12-14' }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        bookings.availability({ serviceId: '1', date: '2026-12-14' }),
      ).rejects.toMatchObject({
        status: 400,
      });
    });

    it('reports a service nobody provides as invalid input', async () => {
      const bookings = createBookingService(
        stubBookingApi({ listStaff: () => Promise.resolve(page([staffDto({ services: [] })])) }),
      );

      await expect(bookings.availability({ serviceId: '1', date: '2026-12-14' })).rejects.toEqual(
        expect.objectContaining({
          fieldErrors: { serviceId: 'no staff member provides this service' },
        }),
      );
    });

    it('rejects invalid ids and time zones before calling booking-api', async () => {
      const bookings = createBookingService(stubBookingApi());

      await expect(
        bookings.availability({ serviceId: 'abc', staffId: '1', date: '2026-12-14' }),
      ).rejects.toBeInstanceOf(InvalidInputError);
      await expect(
        bookings.availability({ serviceId: '1', staffId: '1', date: '2026-12-14', timeZone: '' }),
      ).rejects.toBeInstanceOf(InvalidInputError);
    });

    it('retries without the token when the session token is stale', async () => {
      const stale = () => Promise.reject(httpFailure(401));
      const api = stubBookingApi({ getStaff: stale, getAvailability: stale });
      const anonymousApi = stubBookingApi({
        getStaff: () => Promise.resolve(staffDto()),
        getAvailability: () => Promise.resolve(availabilityDto({ slots: [] })),
      });
      const bookings = createBookingService(api, { anonymousApi });

      const result = await bookings.availability({
        serviceId: '1',
        staffId: '1',
        date: '2026-12-14',
      });

      expect(result.slots).toEqual([]);
    });
  });

  describe('calendar', () => {
    const now = () => new Date('2026-12-13T22:30:00Z');

    it('learns the business zone once and gives today in that zone', async () => {
      const listStaff = vi.fn(() => Promise.resolve(page([staffDto({ id: 2 })])));
      const getAvailability = vi.fn(() =>
        Promise.resolve(availabilityDto({ businessTimeZone: 'Europe/Chisinau' })),
      );
      const zoneCache = createBusinessZoneCache();
      const bookings = createBookingService(stubBookingApi({ listStaff, getAvailability }), {
        zoneCache,
        now,
      });

      expect(await bookings.calendar()).toEqual({
        timeZone: 'Europe/Chisinau',
        today: '2026-12-14',
      });
      expect(await bookings.calendar()).toEqual({
        timeZone: 'Europe/Chisinau',
        today: '2026-12-14',
      });
      expect(getAvailability).toHaveBeenCalledTimes(1);
      expect(getAvailability).toHaveBeenCalledWith({
        serviceId: 1,
        staffId: 2,
        date: '2026-12-14',
      });
    });

    it('reuses the zone seen in an availability response', async () => {
      const zoneCache = createBusinessZoneCache();
      const bookings = createBookingService(
        stubBookingApi({
          getStaff: () => Promise.resolve(staffDto()),
          getAvailability: () =>
            Promise.resolve(availabilityDto({ businessTimeZone: 'America/New_York' })),
        }),
        { zoneCache, now },
      );

      await bookings.availability({ serviceId: '1', staffId: '1', date: '2026-12-14' });

      expect(await bookings.calendar()).toEqual({
        timeZone: 'America/New_York',
        today: '2026-12-13',
      });
    });

    it('falls back to UTC when no staff member provides a service', async () => {
      const bookings = createBookingService(
        stubBookingApi({ listStaff: () => Promise.resolve(page([staffDto({ services: [] })])) }),
        { now },
      );

      expect(await bookings.calendar()).toEqual({ timeZone: 'UTC', today: '2026-12-13' });
    });
  });

  it('creates a booking and maps it', async () => {
    const createBooking = vi.fn(() => Promise.resolve(bookingDto()));
    const bookings = createBookingService(stubBookingApi({ createBooking }));

    const result = await bookings.createBooking({
      serviceId: '1',
      staffId: '1',
      startAt: '2026-12-14T09:00:00+02:00',
    });

    expect(createBooking).toHaveBeenCalledWith({
      serviceId: 1,
      staffId: 1,
      startAt: '2026-12-14T09:00:00+02:00',
    });
    expect(result).toEqual({
      id: '7',
      status: 'PENDING_PAYMENT',
      service: { id: '1', name: 'Haircut' },
      staff: { id: '1', fullName: 'Anna Novak' },
      customer: { id: '4', fullName: 'Demo Customer' },
      start: '2026-12-14T09:00:00+02:00',
      end: '2026-12-14T09:45:00+02:00',
      price: '30.00',
      currency: 'EUR',
      paymentDeadline: '2026-12-13T14:40:00Z',
      createdAt: '2026-12-13T14:25:00Z',
    });
  });

  it('maps a missing payment deadline to null and an unknown booking to null', async () => {
    const getBooking = vi.fn((id: number) =>
      id === 7
        ? Promise.resolve(
            bookingDto({ status: 'CONFIRMED', paymentDeadline: null as unknown as string }),
          )
        : Promise.reject(httpFailure(404)),
    );
    const bookings = createBookingService(stubBookingApi({ getBooking }));

    expect(await bookings.getBooking('7')).toMatchObject({
      status: 'CONFIRMED',
      paymentDeadline: null,
    });
    expect(await bookings.getBooking('8')).toBeNull();
  });

  it('exposes the Stripe checkout page but hides the fake provider URL', async () => {
    const startCheckout = vi
      .fn()
      .mockResolvedValueOnce(
        checkoutDto({ provider: 'STRIPE', checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_1' }),
      )
      .mockResolvedValueOnce(checkoutDto());
    const bookings = createBookingService(stubBookingApi({ startCheckout }));

    expect(await bookings.startCheckout('7')).toEqual({
      bookingId: '7',
      provider: 'STRIPE',
      status: 'PENDING',
      amount: '30.00',
      currency: 'EUR',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_1',
      expiresAt: '2026-12-13T15:25:00Z',
    });
    expect(await bookings.startCheckout('7')).toMatchObject({
      provider: 'FAKE',
      checkoutUrl: null,
    });
    expect(startCheckout).toHaveBeenCalledWith(7);
  });

  it('lists my bookings newest first and validates paging', async () => {
    const listMyBookings = vi.fn(() =>
      Promise.resolve({ ...page([bookingDto({ id: 9 }), bookingDto({ id: 7 })]), size: 20 }),
    );
    const bookings = createBookingService(stubBookingApi({ listMyBookings }));

    const result = await bookings.myBookings({ page: 0, size: 20 });

    expect(listMyBookings).toHaveBeenCalledWith({ page: 0, size: 20 });
    expect(result.items.map((item) => item.id)).toEqual(['9', '7']);
    expect(result.pageInfo).toEqual({ page: 0, size: 20, totalElements: 2, totalPages: 1 });
    await expect(bookings.myBookings({ page: 0, size: 500 })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    await expect(bookings.myBookings({ page: -1, size: 20 })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
    await expect(bookings.myBookings({ page: -1, size: 20 })).rejects.toBeInstanceOf(
      InvalidInputError,
    );
  });

  it('returns the staff schedule ordered by start and checks the range', async () => {
    const myStaffSchedule = vi.fn(() =>
      Promise.resolve([
        bookingDto({ id: 2, start: '2026-12-15T09:00:00+02:00' }),
        bookingDto({ id: 1, start: '2026-12-14T09:00:00+02:00' }),
      ]),
    );
    const bookings = createBookingService(stubBookingApi({ myStaffSchedule }));

    const result = await bookings.staffSchedule({ from: '2026-12-14', to: '2026-12-20' });

    expect(myStaffSchedule).toHaveBeenCalledWith({ from: '2026-12-14', to: '2026-12-20' });
    expect(result.map((booking) => booking.id)).toEqual(['1', '2']);
    await expect(
      bookings.staffSchedule({ from: '2026-12-20', to: '2026-12-14' }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    await expect(
      bookings.staffSchedule({ from: '2026-12-01', to: '2027-01-01' }),
    ).rejects.toBeInstanceOf(InvalidInputError);
    expect(await bookings.staffSchedule({ from: '2026-12-01', to: '2026-12-31' })).toHaveLength(2);
  });

  it('cancels a booking and returns it', async () => {
    const cancelBooking = vi.fn(() =>
      Promise.resolve(
        bookingDto({ status: 'CANCELLED', paymentDeadline: null as unknown as string }),
      ),
    );
    const bookings = createBookingService(stubBookingApi({ cancelBooking }));

    expect(await bookings.cancelBooking('7')).toMatchObject({ id: '7', status: 'CANCELLED' });
    expect(cancelBooking).toHaveBeenCalledWith(7);
    await expect(bookings.cancelBooking('x')).rejects.toBeInstanceOf(InvalidInputError);
  });

  describe('completeFakePayment', () => {
    it('completes the open fake checkout and returns the updated booking', async () => {
      const completeFakeCheckout = vi.fn(() =>
        Promise.resolve(checkoutDto({ status: 'SUCCEEDED' })),
      );
      const bookings = createBookingService(
        stubBookingApi({
          startCheckout: () => Promise.resolve(checkoutDto()),
          completeFakeCheckout,
          getBooking: () => Promise.resolve(bookingDto({ status: 'CONFIRMED' })),
        }),
      );

      const result = await bookings.completeFakePayment('7');

      expect(completeFakeCheckout).toHaveBeenCalledWith('fake_cs_abc-123');
      expect(result.status).toBe('CONFIRMED');
    });

    it('passes on a conflict when the booking is no longer awaiting payment', async () => {
      const bookings = createBookingService(
        stubBookingApi({ startCheckout: () => Promise.reject(httpFailure(409, 'CONFIRMED')) }),
      );

      await expect(bookings.completeFakePayment('7')).rejects.toMatchObject({ status: 409 });
    });

    it('refuses bookings that are paid through Stripe', async () => {
      const completeFakeCheckout = vi.fn();
      const bookings = createBookingService(
        stubBookingApi({
          startCheckout: () => Promise.resolve(checkoutDto({ provider: 'STRIPE' })),
          completeFakeCheckout,
        }),
      );

      await expect(bookings.completeFakePayment('7')).rejects.toBeInstanceOf(PaymentProviderError);
      expect(completeFakeCheckout).not.toHaveBeenCalled();
    });
  });

  it('extracts the fake session id and rejects unexpected URLs', () => {
    expect(fakeSessionId('http://api/api/payments/fake/fake_cs_1/complete')).toBe('fake_cs_1');
    expect(() => fakeSessionId('https://checkout.stripe.com/c/pay/cs_1')).toThrow(
      /unexpected fake checkout URL/,
    );
  });
});

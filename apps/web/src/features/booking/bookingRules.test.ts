import { describe, expect, it } from 'vitest';
import { bookingFixture } from '../../test/handlers';
import { canPay, isCancellable, splitBookings } from './bookingRules';

const now = new Date('2026-12-14T10:00:00Z');

describe('booking rules', () => {
  it.each([
    ['PENDING_PAYMENT', '2026-12-14T11:00:00Z', true],
    ['CONFIRMED', '2026-12-14T11:00:00Z', true],
    ['CONFIRMED', '2026-12-14T10:00:00Z', false],
    ['CANCELLED', '2026-12-15T09:00:00Z', false],
    ['COMPLETED', '2026-12-13T09:00:00Z', false],
  ] as const)('a %s booking starting %s is cancellable: %s', (status, start, expected) => {
    expect(isCancellable(bookingFixture({ status, start }), now)).toBe(expected);
  });

  it('offers payment only while the hold lasts and before the start', () => {
    const pending = (start: string, paymentDeadline: string | null) =>
      bookingFixture({ start, paymentDeadline });
    expect(canPay(pending('2026-12-15T09:00:00Z', '2026-12-14T10:10:00Z'), now)).toBe(true);
    expect(canPay(pending('2026-12-15T09:00:00Z', '2026-12-14T09:59:00Z'), now)).toBe(false);
    expect(canPay(pending('2026-12-14T09:30:00Z', null), now)).toBe(false);
    expect(canPay(bookingFixture({ status: 'CONFIRMED', paymentDeadline: null }), now)).toBe(false);
  });

  it('splits upcoming (soonest first) from past and cancelled (latest first)', () => {
    const bookings = [
      bookingFixture({ id: '1', start: '2026-12-20T09:00:00Z', end: '2026-12-20T09:45:00Z' }),
      bookingFixture({
        id: '2',
        status: 'CONFIRMED',
        start: '2026-12-14T09:30:00Z',
        end: '2026-12-14T10:15:00Z',
      }),
      bookingFixture({
        id: '3',
        status: 'CANCELLED',
        start: '2026-12-21T09:00:00Z',
        end: '2026-12-21T09:45:00Z',
      }),
      bookingFixture({
        id: '4',
        status: 'COMPLETED',
        start: '2026-12-10T09:00:00Z',
        end: '2026-12-10T09:45:00Z',
      }),
    ];

    const { upcoming, past } = splitBookings(bookings, now);

    // Booking 2 is in progress: still upcoming, but no longer cancellable.
    expect(upcoming.map((booking) => booking.id)).toEqual(['2', '1']);
    expect(past.map((booking) => booking.id)).toEqual(['3', '4']);
  });
});

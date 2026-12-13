import type { Booking } from './types';

/** booking-api cancels only unpaid or confirmed bookings that have not started yet. */
export function isCancellable(booking: Booking, now: Date): boolean {
  return (
    (booking.status === 'PENDING_PAYMENT' || booking.status === 'CONFIRMED') &&
    Date.parse(booking.start) > now.getTime()
  );
}

/** An unpaid booking can still be paid while its hold lasts and before it starts. */
export function canPay(booking: Booking, now: Date): boolean {
  return (
    booking.status === 'PENDING_PAYMENT' &&
    Date.parse(booking.start) > now.getTime() &&
    (booking.paymentDeadline === null || Date.parse(booking.paymentDeadline) > now.getTime())
  );
}

/**
 * Upcoming: live bookings that have not ended, soonest first. Past: everything else
 * (finished, completed or cancelled), most recent first.
 */
export function splitBookings(
  bookings: readonly Booking[],
  now: Date,
): { upcoming: Booking[]; past: Booking[] } {
  const live = (booking: Booking) =>
    (booking.status === 'PENDING_PAYMENT' || booking.status === 'CONFIRMED') &&
    Date.parse(booking.end) > now.getTime();
  const byStart = (a: Booking, b: Booking) => Date.parse(a.start) - Date.parse(b.start);
  return {
    upcoming: bookings.filter(live).sort(byStart),
    past: bookings.filter((booking) => !live(booking)).sort((a, b) => byStart(b, a)),
  };
}

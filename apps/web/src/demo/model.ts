import type { BookingStatus, DayOfWeek, Role } from '../gql/graphql';

export interface DemoUser {
  id: string;
  email: string;
  /** The published password of a seeded demo account; null if it cannot be used to sign in. */
  password: string | null;
  /**
   * Accounts made in the demo (sign-up, new staff) keep no password, because visitors may type a
   * real one; they accept any password instead.
   */
  anyPassword: boolean;
  fullName: string;
  role: Role;
  createdAt: string;
  /** The staff profile of a STAFF user. */
  staffId: string | null;
}

export interface DemoService {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  price: string;
  active: boolean;
}

export interface DemoWorkingHours {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
}

export interface DemoStaff {
  id: string;
  fullName: string;
  active: boolean;
  serviceIds: string[];
  workingHours: DemoWorkingHours[];
}

export interface DemoBooking {
  id: string;
  customerId: string;
  serviceId: string;
  staffId: string;
  start: string;
  end: string;
  price: string;
  currency: string;
  status: BookingStatus;
  paymentDeadline: string | null;
  /** Until when the open checkout page is valid; reused like booking-api does. */
  checkoutExpiresAt?: string;
  createdAt: string;
}

/** Everything the in-browser demo backend knows; plain JSON so it can live in localStorage. */
export interface DemoState {
  version: 1;
  /** Local day the data was generated on; bookings are spread around it. */
  seededOn: string;
  users: DemoUser[];
  services: DemoService[];
  staff: DemoStaff[];
  bookings: DemoBooking[];
  /** Stands in for the BFF's session cookie. */
  sessionUserId: string | null;
  nextId: number;
}

/** booking-api's defaults. */
export const SLOT_STEP_MINUTES = 15;
export const HOLD_MINUTES = 15;
export const BOOKING_HORIZON_DAYS = 90;

export function takeId(state: DemoState): string {
  const id = String(state.nextId);
  state.nextId += 1;
  return id;
}

/** Whether a booking occupies its slot: confirmed, or unpaid and still within its hold. */
export function holdsSlot(booking: DemoBooking, now: Date): boolean {
  if (booking.status === 'CONFIRMED') return true;
  return (
    booking.status === 'PENDING_PAYMENT' &&
    booking.paymentDeadline !== null &&
    Date.parse(booking.paymentDeadline) > now.getTime()
  );
}

/**
 * What booking-api's scheduled jobs would have done by `now`: unpaid holds that ran out are
 * cancelled, and confirmed appointments that ended are completed.
 */
export function settle(state: DemoState, now: Date): void {
  for (const booking of state.bookings) {
    if (booking.status === 'PENDING_PAYMENT' && !holdsSlot(booking, now)) {
      booking.status = 'CANCELLED';
      booking.paymentDeadline = null;
    } else if (booking.status === 'CONFIRMED' && Date.parse(booking.end) <= now.getTime()) {
      booking.status = 'COMPLETED';
    }
  }
}

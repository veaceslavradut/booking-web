import { HttpResponse } from 'msw';
import { graphql, type GraphQLResponseBody } from 'msw/graphql';
import { LoginMutation, LogoutMutation, MeQuery, RegisterMutation } from '../features/auth/api';
import {
  AvailabilityQuery,
  BookingCalendarQuery,
  BookingQuery,
  BookingStaffQuery,
  CancelBookingMutation,
  CompleteFakePaymentMutation,
  CreateBookingMutation,
  MyBookingsQuery,
  StartCheckoutMutation,
} from '../features/booking/api';
import { ServicesQuery } from '../features/catalog/api';
import { StaffScheduleQuery } from '../features/schedule/api';
import type {
  AvailabilityQuery as AvailabilityResult,
  BookingFieldsFragment,
  PaymentProvider,
  ServicesQuery as ServicesResult,
  SessionUserFragment,
  StaffScheduleQuery as StaffScheduleResult,
} from '../gql/graphql';

export const GRAPHQL_URL = new URL('/graphql', window.location.origin).toString();
export const api = graphql.link(GRAPHQL_URL);

export const customer: SessionUserFragment = {
  id: '4',
  email: 'customer@booking.local',
  fullName: 'Demo Customer',
  role: 'CUSTOMER',
};

export const admin: SessionUserFragment = {
  id: '1',
  email: 'admin@booking.local',
  fullName: 'Demo Admin',
  role: 'ADMIN',
};

export const staffUser: SessionUserFragment = {
  id: '2',
  email: 'anna@booking.local',
  fullName: 'Anna Novak',
  role: 'STAFF',
};

export const services: ServicesResult['services']['items'] = [
  {
    id: '1',
    name: 'Haircut',
    description: 'Wash, cut and style.',
    durationMinutes: 45,
    price: '30.00',
  },
  {
    id: '3',
    name: 'Hair coloring',
    description: null,
    durationMinutes: 90,
    price: '70.00',
  },
];

export function graphqlError(code: string, message: string, fieldErrors?: Record<string, string>) {
  return HttpResponse.json<GraphQLResponseBody<never>>({
    data: null,
    errors: [{ message, extensions: { code, ...(fieldErrors ? { fieldErrors } : {}) } }],
  });
}

/**
 * Stands in for the BFF's session cookie: login and register set the user, logout clears it,
 * and `me` returns it. Reset after every test.
 */
export const mockSession: { user: SessionUserFragment | null } = { user: null };

/** Starts the test with a signed-in user. */
export function signInAs(user: SessionUserFragment) {
  mockSession.user = user;
}

const meHandler = api.query(MeQuery, () => HttpResponse.json({ data: { me: mockSession.user } }));

export const servicesReturn = (items: ServicesResult['services']['items']) =>
  api.query(ServicesQuery, () =>
    HttpResponse.json({
      data: {
        services: {
          items,
          pageInfo: { totalElements: items.length },
        },
      },
    }),
  );

/** booking-api demo accounts: correct passwords sign in, anything else is rejected. */
export const loginHandler = api.mutation(LoginMutation, ({ variables }) => {
  const accounts: Record<string, [string, SessionUserFragment]> = {
    'customer@booking.local': ['Customer123!', customer],
    'admin@booking.local': ['Admin123!', admin],
    'anna@booking.local': ['Staff123!', staffUser],
  };
  const account = accounts[variables.input.email];
  if (account?.[0] !== variables.input.password) {
    return graphqlError('UNAUTHENTICATED', 'Invalid email or password');
  }
  mockSession.user = account[1];
  return HttpResponse.json({ data: { login: account[1] } });
});

export const registerHandler = api.mutation(RegisterMutation, ({ variables }) => {
  const user: SessionUserFragment = {
    id: '10',
    email: variables.input.email,
    fullName: variables.input.fullName,
    role: 'CUSTOMER',
  };
  mockSession.user = user;
  return HttpResponse.json({ data: { register: user } });
});

export const logoutHandler = api.mutation(LogoutMutation, () => {
  mockSession.user = null;
  return HttpResponse.json({ data: { logout: true } });
});

export const staffMembers = [
  { id: '1', fullName: 'Anna Novak', services: [{ id: '1' }, { id: '3' }] },
  { id: '2', fullName: 'Mark Ellis', services: [{ id: '1' }] },
];

type Slot = AvailabilityResult['availability']['slots'][number];

/** Anna works mornings and evenings, Mark around noon. Times are UTC (tests run with TZ=UTC). */
export function slotsFor(date: string, staffId: string | null | undefined): Slot[] {
  const anna = staffMembers[0] ?? { id: '1', fullName: 'Anna Novak' };
  const mark = staffMembers[1] ?? { id: '2', fullName: 'Mark Ellis' };
  const slot = (time: string, end: string, member: { id: string; fullName: string }): Slot => ({
    start: `${date}T${time}:00Z`,
    end: `${date}T${end}:00Z`,
    staff: { id: member.id, fullName: member.fullName },
  });
  const annas = [slot('09:00', '09:45', anna), slot('18:00', '18:45', anna)];
  const marks = [slot('12:00', '12:45', mark)];
  if (staffId === anna.id) return annas;
  if (staffId === mark.id) return marks;
  return [annas[0], marks[0], annas[1]].filter((item): item is Slot => item !== undefined);
}

/**
 * Stands in for booking-api's bookings and payments. Reset after every test.
 * `taken` lists slot starts someone else books first; `provider` picks the payment provider.
 */
export const mockBookings: {
  byId: Map<string, BookingFieldsFragment>;
  taken: Set<string>;
  provider: PaymentProvider;
  nextId: number;
} = { byId: new Map(), taken: new Set(), provider: 'FAKE', nextId: 7 };

/** The salon's calendar; `today` defaults to the (faked) current UTC date. */
export const mockCalendar: { timeZone: string; today: string | null } = {
  timeZone: 'UTC',
  today: null,
};

type ScheduleBooking = StaffScheduleResult['myStaffSchedule'][number];

/** The signed-in staff member's bookings; `linked: false` mimics an account without a profile. */
export const mockSchedule: { bookings: ScheduleBooking[]; linked: boolean } = {
  bookings: [],
  linked: true,
};

export function scheduleBooking(overrides: Partial<ScheduleBooking> = {}): ScheduleBooking {
  return {
    id: '1',
    status: 'CONFIRMED',
    start: '2026-12-14T09:00:00Z',
    end: '2026-12-14T09:45:00Z',
    service: { id: '1', name: 'Haircut' },
    customer: { id: '4', fullName: 'Demo Customer' },
    ...overrides,
  };
}

export function resetMockBookings() {
  mockSchedule.bookings = [];
  mockSchedule.linked = true;
  mockCalendar.timeZone = 'UTC';
  mockCalendar.today = null;
  mockBookings.byId.clear();
  mockBookings.taken.clear();
  mockBookings.provider = 'FAKE';
  mockBookings.nextId = 7;
}

export function bookingFixture(
  overrides: Partial<BookingFieldsFragment> = {},
): BookingFieldsFragment {
  return {
    id: '7',
    status: 'PENDING_PAYMENT',
    start: '2026-12-14T09:00:00Z',
    end: '2026-12-14T09:45:00Z',
    price: '30.00',
    currency: 'EUR',
    paymentDeadline: '2026-12-13T08:15:00Z',
    service: { id: '1', name: 'Haircut' },
    staff: { id: '1', fullName: 'Anna Novak' },
    ...overrides,
  };
}

/** Puts a booking into the mock store and returns it. */
export function seedBooking(overrides: Partial<BookingFieldsFragment> = {}): BookingFieldsFragment {
  const booking = bookingFixture(overrides);
  mockBookings.byId.set(booking.id, booking);
  return booking;
}

const bookingHandlers = [
  api.query(BookingCalendarQuery, () =>
    HttpResponse.json({
      data: {
        bookingCalendar: {
          timeZone: mockCalendar.timeZone,
          today: mockCalendar.today ?? new Date().toISOString().slice(0, 10),
        },
      },
    }),
  ),
  api.query(BookingStaffQuery, () =>
    HttpResponse.json({ data: { staff: { items: staffMembers } } }),
  ),
  api.query(AvailabilityQuery, ({ variables }) =>
    HttpResponse.json({
      data: {
        availability: {
          date: variables.date,
          timeZone: variables.timeZone ?? 'UTC',
          businessTimeZone: 'UTC',
          durationMinutes: 45,
          slots: slotsFor(variables.date, variables.staffId).filter(
            (slot) => !mockBookings.taken.has(slot.start),
          ),
        },
      },
    }),
  ),
  api.mutation(CreateBookingMutation, ({ variables: { input } }) => {
    if (mockBookings.taken.has(input.startAt)) {
      return graphqlError('CONFLICT', 'This slot has just been booked by someone else.');
    }
    const service = services.find((item) => item.id === input.serviceId);
    const staff = staffMembers.find((member) => member.id === input.staffId);
    if (!service || !staff) return graphqlError('NOT_FOUND', 'Unknown service or staff');
    const booking = seedBooking({
      id: String(mockBookings.nextId++),
      start: input.startAt,
      end: new Date(Date.parse(input.startAt) + service.durationMinutes * 60_000).toISOString(),
      price: service.price,
      service: { id: service.id, name: service.name },
      staff: { id: staff.id, fullName: staff.fullName },
    });
    return HttpResponse.json({ data: { createBooking: booking } });
  }),
  api.query(BookingQuery, ({ variables }) =>
    HttpResponse.json({ data: { booking: mockBookings.byId.get(variables.id) ?? null } }),
  ),
  api.query(StaffScheduleQuery, ({ variables }) => {
    if (!mockSchedule.linked) {
      return graphqlError('NOT_FOUND', 'Staff member for user 2 not found');
    }
    // Business days in the mock calendar's zone; tests use UTC.
    const day = (iso: string) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: mockCalendar.timeZone }).format(new Date(iso));
    const items = mockSchedule.bookings.filter(
      (booking) => day(booking.start) >= variables.from && day(booking.start) <= variables.to,
    );
    return HttpResponse.json({ data: { myStaffSchedule: items } });
  }),
  api.query(MyBookingsQuery, () => {
    const items = [...mockBookings.byId.values()].sort(
      (a, b) => Date.parse(b.start) - Date.parse(a.start),
    );
    return HttpResponse.json({
      data: { myBookings: { items, pageInfo: { totalElements: items.length } } },
    });
  }),
  api.mutation(CancelBookingMutation, ({ variables }) => {
    const booking = mockBookings.byId.get(variables.id);
    if (!booking) return graphqlError('NOT_FOUND', 'Booking not found');
    if (booking.status !== 'PENDING_PAYMENT' && booking.status !== 'CONFIRMED') {
      return graphqlError('CONFLICT', `A ${booking.status} booking cannot be cancelled`);
    }
    if (Date.parse(booking.start) <= Date.now()) {
      return graphqlError('CONFLICT', 'The booking has already started and cannot be cancelled');
    }
    const cancelled = { ...booking, status: 'CANCELLED' as const, paymentDeadline: null };
    mockBookings.byId.set(cancelled.id, cancelled);
    return HttpResponse.json({ data: { cancelBooking: cancelled } });
  }),
  api.mutation(StartCheckoutMutation, ({ variables }) => {
    const booking = mockBookings.byId.get(variables.bookingId);
    if (!booking) return graphqlError('NOT_FOUND', 'Booking not found');
    if (booking.status !== 'PENDING_PAYMENT') {
      return graphqlError('CONFLICT', `Only a booking awaiting payment can be paid`);
    }
    return HttpResponse.json({
      data: {
        startCheckout: {
          bookingId: booking.id,
          provider: mockBookings.provider,
          status: 'PENDING' as const,
          amount: booking.price,
          currency: booking.currency,
          checkoutUrl:
            mockBookings.provider === 'STRIPE' ? 'https://checkout.stripe.test/c/pay/cs_1' : null,
          expiresAt: '2026-12-13T09:00:00Z',
        },
      },
    });
  }),
  api.mutation(CompleteFakePaymentMutation, ({ variables }) => {
    const booking = mockBookings.byId.get(variables.bookingId);
    if (!booking) return graphqlError('NOT_FOUND', 'Booking not found');
    const paid = { ...booking, status: 'CONFIRMED' as const, paymentDeadline: null };
    mockBookings.byId.set(paid.id, paid);
    return HttpResponse.json({ data: { completeFakePayment: paid } });
  }),
];

/** A guest browsing a salon with two services and two specialists. */
export const defaultHandlers = [
  meHandler,
  servicesReturn(services),
  loginHandler,
  registerHandler,
  logoutHandler,
  ...bookingHandlers,
];

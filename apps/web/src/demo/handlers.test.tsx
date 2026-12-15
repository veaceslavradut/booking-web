import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import { screen, waitFor, within } from '@testing-library/react';
import { print } from 'graphql';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminServicesQuery,
  CreateStaffMutation,
  ReplaceWorkingHoursMutation,
} from '../features/admin/api';
import { LoginMutation, LogoutMutation, RegisterMutation } from '../features/auth/api';
import {
  AvailabilityQuery,
  BookingQuery,
  CancelBookingMutation,
  CompleteFakePaymentMutation,
  CreateBookingMutation,
  MyBookingsQuery,
  StartCheckoutMutation,
} from '../features/booking/api';
import { StaffScheduleQuery } from '../features/schedule/api';
import { GRAPHQL_URL } from '../test/handlers';
import { renderApp } from '../test/renderApp';
import { server } from '../test/server';
import { freeSlots } from './availability';
import { dayOf, timeOf } from './calendar';
import type { DemoBooking, DemoState } from './model';
import { createDemoState } from './seed';
import { createMemoryStore, type DemoStore } from './store';
import { createDemoHandlers } from './handlers';

// TZ=UTC in tests; 15 Dec 2026 is a Tuesday.
const NOW = new Date('2026-12-15T08:00:00Z');

let store: DemoStore;

/** Answers the app's GraphQL from a fresh demo backend, optionally already signed in. */
function startDemoBackend(sessionUserId: string | null = null) {
  const state = createDemoState(new Date());
  state.sessionUserId = sessionUserId;
  store = createMemoryStore(state);
  // server.use prepends, so the demo handlers win over the default test handlers.
  server.use(...createDemoHandlers({ store, url: GRAPHQL_URL }));
}

interface GraphQLResult<T> {
  data: T | null;
  errors?: {
    message: string;
    extensions: { code: string; fieldErrors?: Record<string, string> };
  }[];
}

/** The first error of a response, which these tests expect to have failed. */
function errorOf(result: GraphQLResult<unknown>) {
  expect(result.data).toBeNull();
  const [error] = result.errors ?? [];
  if (!error) throw new Error('Expected a GraphQL error');
  return { code: error.extensions.code, ...error };
}

async function send<R, V>(document: TypedDocumentNode<R, V>, variables: V) {
  const response = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: print(document), variables }),
  });
  return (await response.json()) as GraphQLResult<R>;
}

function firstFreeSlot(state: DemoState, serviceId: string, staffId: string, day: string) {
  const service = state.services.find((item) => item.id === serviceId);
  if (!service) throw new Error(`No service ${serviceId}`);
  const [slot] = freeSlots(state, { service, staffId, day, now: new Date() });
  if (!slot) throw new Error(`No free slot on ${day}`);
  return slot;
}

describe('demo backend', () => {
  beforeEach(() => {
    // Only Date is faked, so MSW and user-event keep their real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lets the demo customer sign in, book, pay and see the booking', async () => {
    startDemoBackend();
    // Mark works on Thursday 17 Dec and cuts kids' hair.
    const slot = firstFreeSlot(store.read(), '4', '2', '2026-12-17');
    const time = timeOf(slot.start);
    const { user, router } = renderApp('/book?service=4&staff=2&date=2026-12-17');

    await user.click(await screen.findByRole('radio', { name: time }));
    const summary = screen.getByRole('complementary', { name: 'Your booking' });
    await user.click(within(summary).getByRole('link', { name: 'Sign in to book' }));
    await user.click(await screen.findByRole('button', { name: 'Use Customer' }));
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/book');
    });

    await user.click(await screen.findByRole('radio', { name: time }));
    await user.click(screen.getByRole('button', { name: 'Confirm and pay' }));
    expect(
      await screen.findByRole('heading', { name: 'Pay for your booking' }),
    ).toBeInTheDocument();
    expect(screen.getByText('We hold this time for you until 08:15.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay €18.00' }));
    const checkout = await screen.findByRole('region', { name: 'Demo checkout' });
    await user.click(within(checkout).getByRole('button', { name: 'Pay €18.00' }));

    const booked = await screen.findByRole('heading', { name: "You're booked!" });
    const result = booked.parentElement ?? document.body;
    expect(within(result).getByText('Confirmed')).toBeInTheDocument();
    await user.click(within(result).getByRole('link', { name: 'My bookings' }));

    await screen.findByRole('heading', { name: 'Upcoming' });
    const upcoming = within(screen.getByRole('region', { name: 'Upcoming' }));
    const card = upcoming.getByRole('article', { name: 'Kids haircut' });
    expect(card).toHaveTextContent('with Mark Ellis · €18.00');
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    // The seeded history is there as well.
    expect(upcoming.getByRole('article', { name: 'Hair coloring' })).toBeInTheDocument();
    const past = within(screen.getByRole('region', { name: 'Past and cancelled' }));
    expect(past.getByRole('article', { name: 'Haircut' })).toBeInTheDocument();
    expect(past.getByRole('article', { name: 'Beard trim' })).toBeInTheDocument();

    const saved = store
      .read()
      .bookings.find((item) => item.customerId === '4' && item.serviceId === '4');
    expect(saved).toMatchObject({
      staffId: '2',
      start: slot.start.toISOString(),
      status: 'CONFIRMED',
    });
  });

  it("shows the staff member's own schedule for the week", async () => {
    startDemoBackend('2'); // Anna
    const state = store.read();
    const week = state.bookings.filter((booking) => {
      const day = dayOf(new Date(booking.start));
      return (
        booking.staffId === '1' &&
        booking.status !== 'CANCELLED' &&
        day >= '2026-12-14' &&
        day <= '2026-12-20'
      );
    });
    expect(week.length).toBeGreaterThan(1);
    renderApp('/schedule');

    expect(
      await screen.findByText(`${String(week.length)} bookings this week.`),
    ).toBeInTheDocument();
    const wednesday = week.filter((booking) => booking.start.startsWith('2026-12-16'));
    const day = screen.getByRole('listitem', { name: 'Wed 16 Dec' });
    expect(within(day).getAllByRole('listitem')).toHaveLength(wednesday.length);
    const first = wednesday[0];
    if (first) {
      const customer = state.users.find((item) => item.id === first.customerId);
      expect(within(day).getAllByText(customer?.fullName ?? '?').length).toBeGreaterThan(0);
      expect(within(day).getAllByText(timeOf(new Date(first.start))).length).toBeGreaterThan(0);
    }
    // Weekends are Anna's days off.
    expect(
      within(screen.getByRole('listitem', { name: 'Sat 19 Dec' })).getByText('No bookings'),
    ).toBeInTheDocument();
  });

  it('lets the admin create a service', async () => {
    startDemoBackend('1');
    const { user, router } = renderApp('/admin/services');

    await user.click(await screen.findByRole('link', { name: 'New service' }));
    await user.type(await screen.findByLabelText('Name'), 'Scalp massage');
    await user.clear(screen.getByLabelText('Duration (minutes)'));
    await user.type(screen.getByLabelText('Duration (minutes)'), '25');
    await user.type(screen.getByLabelText('Price'), '19');
    await user.click(screen.getByRole('button', { name: 'Create service' }));

    expect(await screen.findByText('Scalp massage created.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/services');
    const item = await waitFor(
      () =>
        within(screen.getByRole('list', { name: 'Services' }))
          .getByRole('heading', { name: /^Scalp massage/ })
          .closest('li') as HTMLElement,
    );
    expect(within(item).getByText('25 min · €19.00')).toBeInTheDocument();
    expect(store.read().services.at(-1)).toMatchObject({ name: 'Scalp massage', active: true });
  });

  it('rejects a wrong password like the BFF does', async () => {
    startDemoBackend();

    const result = await send(LoginMutation, {
      input: { email: 'customer@booking.local', password: 'nope' },
    });

    expect(result.data).toBeNull();
    expect(result.errors?.[0]).toMatchObject({
      message: 'Invalid email or password',
      extensions: { code: 'UNAUTHENTICATED' },
    });
    expect(store.read().sessionUserId).toBeNull();
  });

  it('answers by role: guests must sign in, customers cannot load admin lists', async () => {
    startDemoBackend();
    expect((await send(MyBookingsQuery, { size: 10 })).errors?.[0]?.extensions.code).toBe(
      'UNAUTHENTICATED',
    );

    await send(LoginMutation, {
      input: { email: 'customer@booking.local', password: 'Customer123!' },
    });

    expect((await send(AdminServicesQuery, { size: 10 })).errors?.[0]?.extensions.code).toBe(
      'FORBIDDEN',
    );
    expect((await send(MyBookingsQuery, { size: 10 })).errors).toBeUndefined();
  });

  it('holds a booked slot until the payment deadline, then frees it', async () => {
    startDemoBackend('4');
    const slot = firstFreeSlot(store.read(), '1', '1', '2026-12-16');
    const input = { serviceId: '1', staffId: '1', startAt: slot.start.toISOString() };

    const created = await send(CreateBookingMutation, { input });
    expect(created.data?.createBooking).toMatchObject({
      status: 'PENDING_PAYMENT',
      paymentDeadline: '2026-12-15T08:15:00.000Z',
    });
    expect((await send(CreateBookingMutation, { input })).errors?.[0]?.extensions.code).toBe(
      'CONFLICT',
    );

    vi.setSystemTime(new Date('2026-12-15T08:15:00Z'));
    const mine = await send(MyBookingsQuery, { size: 100 });
    const expired = mine.data?.myBookings.items.find(
      (item) => item.id === created.data?.createBooking.id,
    );
    expect(expired).toMatchObject({ status: 'CANCELLED', paymentDeadline: null });
    expect((await send(CreateBookingMutation, { input })).data?.createBooking.status).toBe(
      'PENDING_PAYMENT',
    );
  });
});

describe('demo backend rules', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Changes the stored demo data, like another tab would. */
  function change(update: (state: DemoState) => void) {
    const state = store.read();
    update(state);
    store.write(state);
  }

  /** Adds a booking for Haircut with Anna on Wed 16 Dec (or as overridden) and returns its id. */
  function addBooking(overrides: Partial<DemoBooking>): string {
    const id = String(900 + store.read().bookings.length);
    change((state) => {
      state.bookings.push({
        id,
        customerId: '4',
        serviceId: '1',
        staffId: '1',
        start: '2026-12-16T13:00:00.000Z',
        end: '2026-12-16T13:45:00.000Z',
        price: '30.00',
        currency: 'EUR',
        status: 'CONFIRMED',
        paymentDeadline: null,
        createdAt: '2026-12-14T08:00:00.000Z',
        ...overrides,
      });
    });
    return id;
  }

  const stored = (id: string) => store.read().bookings.find((item) => item.id === id);
  const login = (email: string, password: string) =>
    send(LoginMutation, { input: { email, password } });

  describe('sign-in', () => {
    it.each(['Customer123!', 'Staff123!', 'anything'])(
      'does not let seeded sample customers sign in (password %s)',
      async (password) => {
        startDemoBackend();
        expect(errorOf(await login('elena@example.com', password)).code).toBe('UNAUTHENTICATED');
      },
    );

    it('signs the other seeded staff in with the published staff password', async () => {
      startDemoBackend();

      expect(errorOf(await login('mark@booking.local', 'Customer123!')).code).toBe(
        'UNAUTHENTICATED',
      );
      const result = await login('mark@booking.local', 'Staff123!');
      expect(result.data?.login).toMatchObject({ fullName: 'Mark Ellis', role: 'STAFF' });
      expect(store.read().sessionUserId).toBe('3');
    });

    it('lets a new customer sign in later with any password, without storing it', async () => {
      startDemoBackend();
      const registered = await send(RegisterMutation, {
        input: { email: 'new@example.com', fullName: 'New Person', password: 'S3cret-pass!' },
      });
      expect(registered.data?.register).toMatchObject({ role: 'CUSTOMER' });
      await send(LogoutMutation, {});

      const result = await login('NEW@example.com', 'something else');

      expect(result.data?.login).toMatchObject({ email: 'new@example.com' });
      expect(store.read().users.find((item) => item.email === 'new@example.com')).toMatchObject({
        password: null,
        anyPassword: true,
      });
      expect(JSON.stringify(store.read())).not.toContain('S3cret-pass!');
    });

    it('does not store the password of a staff account made by the admin', async () => {
      startDemoBackend('1');
      const created = await send(CreateStaffMutation, {
        input: {
          email: 'nina@booking.local',
          fullName: 'Nina Lee',
          password: 'Staff-S3cret!',
          serviceIds: ['1'],
        },
      });
      expect(created.errors).toBeUndefined();

      expect(JSON.stringify(store.read())).not.toContain('Staff-S3cret!');
      expect((await login('nina@booking.local', 'whatever')).data?.login).toMatchObject({
        role: 'STAFF',
      });
    });
  });

  describe('cancelBooking', () => {
    it.each([
      [
        'completed',
        { status: 'COMPLETED', start: '2026-12-01T13:00:00.000Z', end: '2026-12-01T13:45:00.000Z' },
      ],
      ['cancelled', { status: 'CANCELLED' }],
      ['started', { start: '2026-12-15T07:45:00.000Z', end: '2026-12-15T08:30:00.000Z' }],
    ] satisfies [string, Partial<DemoBooking>][])('refuses a %s booking', async (_, overrides) => {
      startDemoBackend('4');
      const id = addBooking(overrides);
      const before = stored(id)?.status;

      expect(errorOf(await send(CancelBookingMutation, { id })).code).toBe('CONFLICT');
      expect(stored(id)?.status).toBe(before);
    });

    it("lets an admin cancel any customer's booking", async () => {
      startDemoBackend('1');
      const id = addBooking({ customerId: '20' });

      const result = await send(CancelBookingMutation, { id });

      expect(result.data?.cancelBooking).toMatchObject({ id, status: 'CANCELLED' });
      expect(stored(id)?.status).toBe('CANCELLED');
    });

    it('does not let staff cancel', async () => {
      startDemoBackend('2');
      const id = addBooking({});

      expect(errorOf(await send(CancelBookingMutation, { id })).code).toBe('FORBIDDEN');
      expect(stored(id)?.status).toBe('CONFIRMED');
    });
  });

  describe("another customer's booking", () => {
    function othersPendingBooking() {
      startDemoBackend('4');
      return addBooking({
        customerId: '20',
        status: 'PENDING_PAYMENT',
        paymentDeadline: '2026-12-15T08:10:00.000Z',
      });
    }

    it('is invisible to the customer', async () => {
      const id = othersPendingBooking();
      const result = await send(BookingQuery, { id });

      expect(result.errors).toBeUndefined();
      expect(result.data?.booking).toBeNull();
    });

    it.each([
      ['cancelled', (id: string) => send(CancelBookingMutation, { id })],
      ['paid for', (id: string) => send(StartCheckoutMutation, { bookingId: id })],
      ['confirmed', (id: string) => send(CompleteFakePaymentMutation, { bookingId: id })],
    ])('cannot be %s by the customer', async (_, act) => {
      const id = othersPendingBooking();

      expect(errorOf(await act(id)).code).toBe('NOT_FOUND');
      expect(stored(id)).toMatchObject({
        status: 'PENDING_PAYMENT',
        paymentDeadline: '2026-12-15T08:10:00.000Z',
      });
    });
  });

  describe('startCheckout', () => {
    const at = (time: string) => {
      vi.setSystemTime(new Date(`2026-12-15T${time}:00Z`));
    };
    const checkout = (bookingId: string) => send(StartCheckoutMutation, { bookingId });

    /** A booking made at 08:00, so held until 08:15. */
    async function newBooking() {
      startDemoBackend('4');
      const slot = firstFreeSlot(store.read(), '1', '1', '2026-12-16');
      const created = await send(CreateBookingMutation, {
        input: { serviceId: '1', staffId: '1', startAt: slot.start.toISOString() },
      });
      const id = created.data?.createBooking.id;
      if (!id) throw new Error('Booking failed');
      expect(stored(id)?.paymentDeadline).toBe('2026-12-15T08:15:00.000Z');
      return id;
    }

    it('reuses the open checkout page and extends the hold only when it is nearly over', async () => {
      const id = await newBooking();

      // A 31-minute page; the hold lasts 5 minutes longer, for the payment webhook.
      expect((await checkout(id)).data?.startCheckout.expiresAt).toBe('2026-12-15T08:31:00.000Z');
      expect(stored(id)?.paymentDeadline).toBe('2026-12-15T08:36:00.000Z');

      at('08:20'); // 11 minutes left: the same page
      expect((await checkout(id)).data?.startCheckout.expiresAt).toBe('2026-12-15T08:31:00.000Z');
      expect(stored(id)?.paymentDeadline).toBe('2026-12-15T08:36:00.000Z');

      at('08:27'); // 4 minutes left: a new page
      expect((await checkout(id)).data?.startCheckout.expiresAt).toBe('2026-12-15T08:58:00.000Z');
      expect(stored(id)?.paymentDeadline).toBe('2026-12-15T09:03:00.000Z');
    });

    it('never shortens a longer hold', async () => {
      startDemoBackend('4');
      const id = addBooking({
        status: 'PENDING_PAYMENT',
        paymentDeadline: '2026-12-15T10:00:00.000Z',
      });

      expect((await checkout(id)).data?.startCheckout.expiresAt).toBe('2026-12-15T08:31:00.000Z');
      expect(stored(id)?.paymentDeadline).toBe('2026-12-15T10:00:00.000Z');
    });

    it('refuses to take payment once the hold has run out', async () => {
      const id = await newBooking();
      await checkout(id);

      at('09:36'); // the hold ended at 08:36
      expect(errorOf(await checkout(id)).code).toBe('CONFLICT');
      expect(errorOf(await send(CompleteFakePaymentMutation, { bookingId: id })).code).toBe(
        'CONFLICT',
      );
      // Saved data is settled when it is next read, so ask the API rather than the store.
      expect((await send(BookingQuery, { id })).data?.booking).toMatchObject({
        status: 'CANCELLED',
        paymentDeadline: null,
      });
    });
  });

  describe('availability', () => {
    it('rejects a service nobody provides when no staff member is chosen', async () => {
      startDemoBackend();
      change((state) => {
        state.services.push({
          id: '800',
          name: 'Scalp massage',
          description: null,
          durationMinutes: 30,
          price: '20.00',
          active: true,
        });
      });

      const error = errorOf(
        await send(AvailabilityQuery, { serviceId: '800', date: '2026-12-16' }),
      );

      expect(error.code).toBe('BAD_USER_INPUT');
      expect(error.message).toBe('Nobody provides this service yet');
      expect(error.extensions.fieldErrors).toHaveProperty('serviceId');
    });

    it('has no free times with a staff member who does not provide the service', async () => {
      startDemoBackend();
      // Manicure is Sofia's; Anna works on Wednesday but does not do nails.
      const result = await send(AvailabilityQuery, {
        serviceId: '6',
        staffId: '1',
        date: '2026-12-16',
      });

      expect(result.errors).toBeUndefined();
      expect(result.data?.availability.slots).toEqual([]);
    });
  });

  describe('myStaffSchedule', () => {
    it.each([
      ['ends before it starts', '2026-12-13'],
      ['is longer than 31 days', '2027-01-14'],
    ])('rejects a range that %s', async (_, to) => {
      startDemoBackend('2');
      const error = errorOf(await send(StaffScheduleQuery, { from: '2026-12-14', to }));

      expect(error.code).toBe('BAD_USER_INPUT');
      expect(error.extensions.fieldErrors).toHaveProperty('to');
    });

    it('accepts a range of exactly 31 days', async () => {
      startDemoBackend('2');
      const result = await send(StaffScheduleQuery, { from: '2026-12-14', to: '2027-01-13' });

      expect(result.errors).toBeUndefined();
      expect(result.data?.myStaffSchedule.length).toBeGreaterThan(0);
    });
  });

  describe('replaceWorkingHours', () => {
    const annasHours = () => store.read().staff.find((item) => item.id === '1')?.workingHours;

    it('points at each invalid day', async () => {
      startDemoBackend('1');
      const before = annasHours();

      const error = errorOf(
        await send(ReplaceWorkingHoursMutation, {
          staffId: '1',
          days: [
            { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '17:00' },
            { dayOfWeek: 'TUESDAY', startTime: '17:00', endTime: '09:00' },
            { dayOfWeek: 'WEDNESDAY', startTime: '9:00', endTime: '17:00' },
            { dayOfWeek: 'THURSDAY', startTime: '09:00', endTime: '24:00' },
          ],
        }),
      );

      expect(error.code).toBe('BAD_USER_INPUT');
      expect(error.extensions.fieldErrors).toEqual({
        'days[1]': 'start time must be before end time',
        'days[2]': 'times must be in HH:mm format',
        'days[3]': 'times must be in HH:mm format',
      });
      expect(annasHours()).toEqual(before);
    });

    it('rejects the same day twice', async () => {
      startDemoBackend('1');
      const before = annasHours();

      const error = errorOf(
        await send(ReplaceWorkingHoursMutation, {
          staffId: '1',
          days: [
            { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '12:00' },
            { dayOfWeek: 'MONDAY', startTime: '13:00', endTime: '17:00' },
          ],
        }),
      );

      expect(error.code).toBe('BAD_USER_INPUT');
      expect(annasHours()).toEqual(before);
    });
  });
});

import { describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS } from './accounts';
import { dayOf, timeOf, weekdayOf } from './calendar';
import type { DemoBooking, DemoState } from './model';
import { holdsSlot, settle, takeId } from './model';
import { createDemoState } from './seed';

// TZ=UTC in tests. A full week of "now"s, so every weekday lands in the seed's day arithmetic
// (14 Dec 2026 is a Monday).
const WEEK = Array.from(
  { length: 7 },
  (_, index) => new Date(Date.UTC(2026, 11, 14 + index, 9, 30)),
);

describe('createDemoState', () => {
  it('is deterministic for a given now', () => {
    const now = new Date('2026-12-15T08:00:00Z');
    expect(createDemoState(now)).toEqual(createDemoState(now));
  });

  it('starts signed out, seeded today, with ids that do not clash with seeded bookings', () => {
    const now = new Date('2026-12-15T08:00:00Z');
    const state = createDemoState(now);

    expect(state.sessionUserId).toBeNull();
    expect(state.seededOn).toBe('2026-12-15');
    expect(state.bookings.length).toBeGreaterThan(20);
    const taken = new Set([...state.bookings, ...state.users, ...state.services].map((x) => x.id));
    expect(taken.has(takeId(state))).toBe(false);
  });

  it.each(WEEK.map((now) => [weekdayOf(dayOf(now)), now] as const))(
    'never double-books a staff member (seeded on %s)',
    (_, now) => {
      const state = createDemoState(now);
      const live = state.bookings.filter((booking) => booking.status !== 'CANCELLED');
      for (const a of live) {
        for (const b of live) {
          if (a === b || a.staffId !== b.staffId) continue;
          const overlap =
            Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);
          expect(overlap, `bookings ${a.id} and ${b.id} overlap`).toBe(false);
        }
      }
    },
  );

  it.each(WEEK.map((now) => [weekdayOf(dayOf(now)), now] as const))(
    "keeps every booking within its staff member's working hours (seeded on %s)",
    (_, now) => {
      const state = createDemoState(now);
      for (const booking of state.bookings) {
        const member = state.staff.find((item) => item.id === booking.staffId);
        const start = new Date(booking.start);
        const shift = member?.workingHours.find(
          (item) => item.dayOfWeek === weekdayOf(dayOf(start)),
        );
        expect(shift, `booking ${booking.id} is on a day off`).toBeDefined();
        expect(
          { start: timeOf(start), end: timeOf(new Date(booking.end)) },
          `booking ${booking.id} on ${dayOf(start)}`,
        ).toSatisfy(
          (times: { start: string; end: string }) =>
            !!shift && times.start >= shift.startTime && times.end <= shift.endTime,
        );
        expect(dayOf(new Date(booking.end))).toBe(dayOf(start));
      }
    },
  );

  it.each(WEEK.map((now) => [weekdayOf(dayOf(now)), now] as const))(
    'gives the demo customer an upcoming, a completed and a cancelled booking (seeded on %s)',
    (_, now) => {
      const state = createDemoState(now);
      const mine = state.bookings.filter((booking) => booking.customerId === '4');
      const upcoming = mine.filter(
        (booking) => booking.status === 'CONFIRMED' && Date.parse(booking.start) > now.getTime(),
      );

      expect(upcoming).toHaveLength(1);
      expect(mine.filter((booking) => booking.status === 'COMPLETED')).toHaveLength(1);
      expect(mine.filter((booking) => booking.status === 'CANCELLED')).toHaveLength(1);
    },
  );

  it('has already settled the past: nothing that ended is still confirmed', () => {
    const now = new Date('2026-12-15T08:00:00Z');
    const state = createDemoState(now);

    for (const booking of state.bookings) {
      if (Date.parse(booking.end) <= now.getTime()) {
        expect(['COMPLETED', 'CANCELLED']).toContain(booking.status);
      }
      expect(booking.status).not.toBe('PENDING_PAYMENT');
    }
  });

  it('seeds a user for every demo account, with its password and role', () => {
    const { users } = createDemoState(new Date('2026-12-15T08:00:00Z'));

    for (const account of DEMO_ACCOUNTS) {
      expect(users.find((user) => user.email === account.email)).toMatchObject({
        password: account.password,
        role: account.role,
      });
    }
    expect(users.find((user) => user.email === 'anna@booking.local')?.staffId).toBe('1');
    expect(new Set(users.map((user) => user.email.toLowerCase())).size).toBe(users.length);
  });
});

describe('settle', () => {
  const NOW = new Date('2026-12-15T12:00:00Z');

  function stateWith(...bookings: Partial<DemoBooking>[]): DemoState {
    return {
      ...createDemoState(NOW),
      bookings: bookings.map((overrides, index) => ({
        id: String(500 + index),
        customerId: '4',
        serviceId: '1',
        staffId: '1',
        start: '2026-12-16T10:00:00.000Z',
        end: '2026-12-16T10:45:00.000Z',
        price: '30.00',
        currency: 'EUR',
        status: 'CONFIRMED',
        paymentDeadline: null,
        createdAt: '2026-12-14T08:00:00.000Z',
        ...overrides,
      })),
    };
  }

  const statuses = (state: DemoState) => state.bookings.map((booking) => booking.status);

  it('cancels unpaid bookings whose hold ran out and keeps the others', () => {
    const state = stateWith(
      { status: 'PENDING_PAYMENT', paymentDeadline: '2026-12-15T12:00:00.000Z' },
      { status: 'PENDING_PAYMENT', paymentDeadline: '2026-12-15T12:00:01.000Z' },
    );

    settle(state, NOW);

    expect(statuses(state)).toEqual(['CANCELLED', 'PENDING_PAYMENT']);
    expect(state.bookings[0]?.paymentDeadline).toBeNull();
    expect(state.bookings[1]?.paymentDeadline).toBe('2026-12-15T12:00:01.000Z');
  });

  it('completes confirmed bookings that have ended, not those still running', () => {
    const state = stateWith(
      { start: '2026-12-15T11:15:00.000Z', end: '2026-12-15T12:00:00.000Z' },
      { start: '2026-12-15T11:30:00.000Z', end: '2026-12-15T12:15:00.000Z' },
      { status: 'CANCELLED', start: '2026-12-14T10:00:00.000Z', end: '2026-12-14T10:45:00.000Z' },
    );

    settle(state, NOW);

    expect(statuses(state)).toEqual(['COMPLETED', 'CONFIRMED', 'CANCELLED']);
  });

  it('treats only confirmed bookings and live holds as holding their slot', () => {
    const [confirmed, live, expired, cancelled] = stateWith(
      {},
      { status: 'PENDING_PAYMENT', paymentDeadline: '2026-12-15T12:10:00.000Z' },
      { status: 'PENDING_PAYMENT', paymentDeadline: '2026-12-15T11:50:00.000Z' },
      { status: 'CANCELLED' },
    ).bookings;

    expect([confirmed, live, expired, cancelled].map((b) => b && holdsSlot(b, NOW))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

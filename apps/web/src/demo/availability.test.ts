import { describe, expect, it } from 'vitest';
import { freeSlots, isBookableDay, isSlotFree } from './availability';
import { timeOf } from './calendar';
import type { DemoBooking, DemoService, DemoState } from './model';
import { createDemoState } from './seed';

// Tests run with TZ=UTC, so the demo salon's local time is UTC. 15 Dec 2026 is a Tuesday:
// Anna works 09:00–17:00, Mark 11:00–19:00; both cut hair (45 min).
const NOW = new Date('2026-12-15T08:00:00Z');
const DAY = '2026-12-15';

/** The seeded catalog and staff, without anybody's appointments. */
function emptySalon(): DemoState {
  return { ...createDemoState(NOW), bookings: [] };
}

function service(state: DemoState, name: string): DemoService {
  const found = state.services.find((item) => item.name === name);
  if (!found) throw new Error(`No service ${name}`);
  return found;
}

function booking(overrides: Partial<DemoBooking>): DemoBooking {
  return {
    id: '500',
    customerId: '20',
    serviceId: '1',
    staffId: '1',
    start: '2026-12-15T10:00:00.000Z',
    end: '2026-12-15T10:45:00.000Z',
    price: '30.00',
    currency: 'EUR',
    status: 'CONFIRMED',
    paymentDeadline: null,
    createdAt: '2026-12-14T08:00:00.000Z',
    ...overrides,
  };
}

const times = (slots: readonly { start: Date }[]) => slots.map((slot) => timeOf(slot.start));

describe('freeSlots', () => {
  it("steps through the staff member's shift every 15 minutes, leaving room for the service", () => {
    const state = emptySalon();
    const slots = freeSlots(state, {
      service: service(state, 'Haircut'),
      staffId: '1',
      day: DAY,
      now: NOW,
    });

    expect(times(slots).slice(0, 3)).toEqual(['09:00', '09:15', '09:30']);
    // The last 45-minute haircut must end by 17:00.
    expect(times(slots).at(-1)).toBe('16:15');
    expect(slots).toHaveLength(30);
    for (const slot of slots) {
      expect(slot.end.getTime() - slot.start.getTime()).toBe(45 * 60_000);
      expect(slot.staff.fullName).toBe('Anna Novak');
    }
  });

  it('offers nothing on a day the staff member does not work', () => {
    const state = emptySalon();
    // Anna does not work on Saturdays.
    expect(
      freeSlots(state, {
        service: service(state, 'Haircut'),
        staffId: '1',
        day: '2026-12-19',
        now: NOW,
      }),
    ).toEqual([]);
  });

  it('leaves out start times that are not in the future', () => {
    const state = emptySalon();
    const slots = freeSlots(state, {
      service: service(state, 'Haircut'),
      staffId: '1',
      day: DAY,
      now: new Date('2026-12-15T10:00:00Z'),
    });

    expect(times(slots)[0]).toBe('10:15');
  });

  it('blocks times that overlap a confirmed booking, but not touching ones', () => {
    const state = emptySalon();
    state.bookings.push(booking({ status: 'CONFIRMED' }));
    const slots = times(
      freeSlots(state, { service: service(state, 'Haircut'), staffId: '1', day: DAY, now: NOW }),
    );

    expect(slots).toContain('09:15'); // ends exactly when the booking starts
    for (const taken of ['09:30', '09:45', '10:00', '10:15', '10:30']) {
      expect(slots).not.toContain(taken);
    }
    expect(slots).toContain('10:45'); // starts exactly when the booking ends
  });

  it('blocks times held by an unpaid booking until its payment deadline passes', () => {
    const state = emptySalon();
    state.bookings.push(
      booking({ status: 'PENDING_PAYMENT', paymentDeadline: '2026-12-15T08:15:00.000Z' }),
    );
    const query = { service: service(state, 'Haircut'), staffId: '1', day: DAY };

    expect(times(freeSlots(state, { ...query, now: NOW }))).not.toContain('10:00');
    expect(times(freeSlots(state, { ...query, now: new Date('2026-12-15T08:15:00Z') }))).toContain(
      '10:00',
    );
  });

  it('ignores cancelled bookings and bookings of other staff', () => {
    const state = emptySalon();
    state.bookings.push(
      booking({ id: '501', status: 'CANCELLED' }),
      booking({ id: '502', staffId: '2' }),
    );

    expect(
      times(
        freeSlots(state, { service: service(state, 'Haircut'), staffId: '1', day: DAY, now: NOW }),
      ),
    ).toContain('10:00');
  });

  it('gives one slot per start time for "any staff", taking the first free provider', () => {
    const state = emptySalon();
    // Anna is busy at 11:00, so Mark takes that time.
    state.bookings.push(
      booking({ start: '2026-12-15T11:00:00.000Z', end: '2026-12-15T11:45:00.000Z' }),
    );
    const slots = freeSlots(state, { service: service(state, 'Haircut'), day: DAY, now: NOW });
    const starts = slots.map((slot) => slot.start.getTime());

    expect(new Set(starts).size).toBe(starts.length);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    // Anna from 09:00, Mark until his last haircut at 18:15.
    expect(times(slots)[0]).toBe('09:00');
    expect(times(slots).at(-1)).toBe('18:15');
    const by = (time: string) => slots.find((slot) => timeOf(slot.start) === time)?.staff.fullName;
    expect(by('09:00')).toBe('Anna Novak');
    expect(by('11:00')).toBe('Mark Ellis');
    expect(by('12:00')).toBe('Anna Novak');
    expect(by('18:00')).toBe('Mark Ellis');
  });

  it('offers nothing for an inactive service', () => {
    const state = emptySalon();
    const inactive = service(state, 'Hot towel shave');
    expect(inactive.active).toBe(false);

    expect(freeSlots(state, { service: inactive, day: DAY, now: NOW })).toEqual([]);
  });

  it('offers nothing outside the bookable range', () => {
    const state = emptySalon();
    const haircut = service(state, 'Haircut');

    expect(freeSlots(state, { service: haircut, day: '2026-12-14', now: NOW })).toEqual([]);
    // 90 days ahead is the last bookable day (a Monday); 91 is too far.
    expect(freeSlots(state, { service: haircut, day: '2027-03-15', now: NOW })).not.toEqual([]);
    expect(freeSlots(state, { service: haircut, day: '2027-03-16', now: NOW })).toEqual([]);
  });
});

describe('isBookableDay', () => {
  it('accepts today up to 90 days ahead', () => {
    expect(isBookableDay('2026-12-14', NOW)).toBe(false);
    expect(isBookableDay('2026-12-15', NOW)).toBe(true);
    expect(isBookableDay('2027-03-15', NOW)).toBe(true);
    expect(isBookableDay('2027-03-16', NOW)).toBe(false);
  });
});

describe('isSlotFree', () => {
  it('is true only for a free start on the slot grid', () => {
    const state = emptySalon();
    state.bookings.push(booking({}));
    const query = { service: service(state, 'Haircut'), staffId: '1', now: NOW };

    expect(isSlotFree(state, { ...query, start: new Date('2026-12-15T10:45:00Z') })).toBe(true);
    expect(isSlotFree(state, { ...query, start: new Date('2026-12-15T10:15:00Z') })).toBe(false);
    expect(isSlotFree(state, { ...query, start: new Date('2026-12-15T10:50:00Z') })).toBe(false);
    // After Anna's shift, and for someone who does not cut hair.
    expect(isSlotFree(state, { ...query, start: new Date('2026-12-15T16:30:00Z') })).toBe(false);
    expect(
      isSlotFree(state, { ...query, staffId: '3', start: new Date('2026-12-15T10:45:00Z') }),
    ).toBe(false);
  });
});

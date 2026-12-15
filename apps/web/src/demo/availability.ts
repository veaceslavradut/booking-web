import { atTime, dayOf, shiftDay, weekdayOf } from './calendar';
import type { DemoService, DemoStaff, DemoState } from './model';
import { BOOKING_HORIZON_DAYS, holdsSlot, SLOT_STEP_MINUTES } from './model';

export interface FreeSlot {
  start: Date;
  end: Date;
  staff: DemoStaff;
}

/** Active staff members who provide the service, optionally only one of them. */
export function providersOf(
  state: DemoState,
  serviceId: string,
  staffId?: string | null,
): DemoStaff[] {
  return state.staff.filter(
    (member) =>
      member.active &&
      member.serviceIds.includes(serviceId) &&
      (staffId == null || member.id === staffId),
  );
}

/** Whether `day` is in the bookable range: from today up to booking-api's horizon. */
export function isBookableDay(day: string, now: Date): boolean {
  const today = dayOf(now);
  return day >= today && day <= shiftDay(today, BOOKING_HORIZON_DAYS);
}

function isFree(state: DemoState, member: DemoStaff, start: Date, end: Date, now: Date) {
  return !state.bookings.some(
    (booking) =>
      booking.staffId === member.id &&
      holdsSlot(booking, now) &&
      Date.parse(booking.start) < end.getTime() &&
      Date.parse(booking.end) > start.getTime(),
  );
}

function slotsOf(
  state: DemoState,
  member: DemoStaff,
  service: DemoService,
  day: string,
  now: Date,
): FreeSlot[] {
  const shift = member.workingHours.find((item) => item.dayOfWeek === weekdayOf(day));
  if (!shift) return [];
  const closing = atTime(day, shift.endTime).getTime();
  const duration = service.durationMinutes * 60_000;
  const slots: FreeSlot[] = [];
  for (
    let start = atTime(day, shift.startTime).getTime();
    start + duration <= closing;
    start += SLOT_STEP_MINUTES * 60_000
  ) {
    const slot = { start: new Date(start), end: new Date(start + duration), staff: member };
    if (start > now.getTime() && isFree(state, member, slot.start, slot.end, now)) {
      slots.push(slot);
    }
  }
  return slots;
}

/**
 * Free slots for a service on one day, like booking-api's availability: one per start time,
 * ordered by start; without a staff member, the first free provider takes each time.
 */
export function freeSlots(
  state: DemoState,
  query: { service: DemoService; staffId?: string | null; day: string; now: Date },
): FreeSlot[] {
  const { service, staffId, day, now } = query;
  if (!service.active || !isBookableDay(day, now)) return [];
  const byStart = new Map<number, FreeSlot>();
  for (const member of providersOf(state, service.id, staffId)) {
    for (const slot of slotsOf(state, member, service, day, now)) {
      if (!byStart.has(slot.start.getTime())) byStart.set(slot.start.getTime(), slot);
    }
  }
  return [...byStart.values()].sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Whether the staff member can take the service at exactly `start`. */
export function isSlotFree(
  state: DemoState,
  query: { service: DemoService; staffId: string; start: Date; now: Date },
): boolean {
  return freeSlots(state, {
    service: query.service,
    staffId: query.staffId,
    day: dayOf(query.start),
    now: query.now,
  }).some((slot) => slot.start.getTime() === query.start.getTime());
}

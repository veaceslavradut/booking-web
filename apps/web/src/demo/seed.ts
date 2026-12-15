import { config } from '../config';
import { DEMO_ACCOUNTS } from './accounts';
import { atTime, dayOf, shiftDay, weekdayOf } from './calendar';
import type {
  DemoBooking,
  DemoService,
  DemoStaff,
  DemoState,
  DemoUser,
  DemoWorkingHours,
} from './model';
import { settle } from './model';

// Mirrors booking-api's demo data (db/demo/R__demo_data.sql) with a few more services, a third
// specialist and other customers' appointments, so the calendar does not look empty.

const WEEKDAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;

function hours(
  days: readonly DemoWorkingHours['dayOfWeek'][],
  startTime: string,
  endTime: string,
): DemoWorkingHours[] {
  return days.map((dayOfWeek) => ({ dayOfWeek, startTime, endTime }));
}

function seedServices(): DemoService[] {
  const service = (
    id: string,
    name: string,
    durationMinutes: number,
    price: string,
    description: string | null,
    active = true,
  ): DemoService => ({ id, name, description, durationMinutes, price, active });
  return [
    service('1', 'Haircut', 45, '30.00', 'Wash, cut and style.'),
    service('2', 'Beard trim', 20, '15.00', 'Shape and trim with hot towel finish.'),
    service('3', 'Hair coloring', 90, '70.00', 'Full color with consultation.'),
    service('4', 'Kids haircut', 30, '18.00', 'For children under 12.'),
    service('5', 'Blow-dry & styling', 30, '22.00', null),
    service('6', 'Manicure', 40, '25.00', 'Shape, cuticle care and polish.'),
    service('7', 'Hot towel shave', 30, '20.00', 'Back in spring.', false),
  ];
}

function seedStaff(): DemoStaff[] {
  return [
    {
      id: '1',
      fullName: 'Anna Novak',
      active: true,
      serviceIds: ['1', '3', '4', '5'],
      // Late shifts at the end of the week, for "after 6pm" requests.
      workingHours: [
        ...hours(['MONDAY', 'TUESDAY', 'WEDNESDAY'], '09:00', '17:00'),
        ...hours(['THURSDAY', 'FRIDAY'], '12:00', '20:00'),
      ],
    },
    {
      id: '2',
      fullName: 'Mark Ellis',
      active: true,
      serviceIds: ['1', '2', '4'],
      workingHours: hours(
        ['TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
        '11:00',
        '19:00',
      ),
    },
    {
      id: '3',
      fullName: 'Sofia Marin',
      active: true,
      serviceIds: ['3', '5', '6'],
      workingHours: [
        ...hours(WEEKDAYS, '10:00', '18:00'),
        ...hours(['SATURDAY'], '10:00', '15:00'),
      ],
    },
    { id: '4', fullName: 'Olga Rusu', active: false, serviceIds: ['6'], workingHours: [] },
  ];
}

const OTHER_CUSTOMERS = [
  'Elena Ceban',
  'Ion Rotaru',
  'Maria Lungu',
  'Victor Popa',
  'Irina Moraru',
  'Andrei Sirbu',
];

function seedUsers(createdAt: string): DemoUser[] {
  // booking-api's demo staff all share the published staff password; other customers have none.
  const staffPassword = DEMO_ACCOUNTS.find((item) => item.role === 'STAFF')?.password ?? null;
  const password = (email: string, role: DemoUser['role']) =>
    DEMO_ACCOUNTS.find((item) => item.email === email)?.password ??
    (role === 'STAFF' ? staffPassword : null);
  const user = (
    id: string,
    email: string,
    fullName: string,
    role: DemoUser['role'],
    staffId: string | null = null,
  ): DemoUser => ({
    id,
    email,
    password: password(email, role),
    anyPassword: false,
    fullName,
    role,
    createdAt,
    staffId,
  });
  return [
    user('1', 'admin@booking.local', 'Demo Admin', 'ADMIN'),
    user('2', 'anna@booking.local', 'Anna Novak', 'STAFF', '1'),
    user('3', 'mark@booking.local', 'Mark Ellis', 'STAFF', '2'),
    user('4', 'customer@booking.local', 'Demo Customer', 'CUSTOMER'),
    user('5', 'sofia@booking.local', 'Sofia Marin', 'STAFF', '3'),
    ...OTHER_CUSTOMERS.map((fullName, index) =>
      user(
        String(20 + index),
        `${(fullName.split(' ')[0] ?? 'guest').toLowerCase()}@example.com`,
        fullName,
        'CUSTOMER',
      ),
    ),
  ];
}

interface Seeding {
  state: DemoState;
  now: Date;
  nextBookingId: number;
}

function worksOn(member: DemoStaff, day: string) {
  return member.workingHours.find((item) => item.dayOfWeek === weekdayOf(day));
}

/** The nearest day from `from` (stepping by `direction`) the staff member works. */
function workingDay(member: DemoStaff, from: string, direction: 1 | -1): string {
  let day = from;
  for (let step = 0; step < 7 && !worksOn(member, day); step += 1) {
    day = shiftDay(day, direction);
  }
  return day;
}

function overlaps(seeding: Seeding, staffId: string, start: Date, end: Date) {
  return seeding.state.bookings.some(
    (booking) =>
      booking.staffId === staffId &&
      booking.status !== 'CANCELLED' &&
      Date.parse(booking.start) < end.getTime() &&
      Date.parse(booking.end) > start.getTime(),
  );
}

function addBooking(
  seeding: Seeding,
  input: { customerId: string; serviceId: string; staffId: string; day: string; time: string },
  status: 'CONFIRMED' | 'CANCELLED' = 'CONFIRMED',
): boolean {
  const service = seeding.state.services.find((item) => item.id === input.serviceId);
  const member = seeding.state.staff.find((item) => item.id === input.staffId);
  const shift = member && worksOn(member, input.day);
  if (!service || !shift) return false;
  const start = atTime(input.day, input.time);
  const end = new Date(start.getTime() + service.durationMinutes * 60_000);
  if (start < atTime(input.day, shift.startTime) || end > atTime(input.day, shift.endTime)) {
    return false;
  }
  if (status !== 'CANCELLED' && overlaps(seeding, input.staffId, start, end)) return false;

  const booking: DemoBooking = {
    id: String(seeding.nextBookingId++),
    customerId: input.customerId,
    serviceId: service.id,
    staffId: input.staffId,
    start: start.toISOString(),
    end: end.toISOString(),
    price: service.price,
    currency: config.currency,
    status,
    paymentDeadline: null,
    createdAt: new Date(
      Math.min(start.getTime(), seeding.now.getTime()) - 86_400_000,
    ).toISOString(),
  };
  seeding.state.bookings.push(booking);
  return true;
}

/** A few appointments of the demo customer: one done, one coming up, one cancelled. */
function seedCustomerBookings(seeding: Seeding, today: string) {
  const [anna, mark, sofia] = seeding.state.staff;
  if (!anna || !mark || !sofia) return;
  addBooking(seeding, {
    customerId: '4',
    serviceId: '1',
    staffId: anna.id,
    day: workingDay(anna, shiftDay(today, -9), -1),
    // Inside both of Anna's shifts (09:00–17:00 early in the week, 12:00–20:00 later).
    time: '13:00',
  });
  addBooking(seeding, {
    customerId: '4',
    serviceId: '3',
    staffId: sofia.id,
    day: workingDay(sofia, shiftDay(today, 3), 1),
    time: '11:00',
  });
  addBooking(
    seeding,
    {
      customerId: '4',
      serviceId: '2',
      staffId: mark.id,
      day: workingDay(mark, shiftDay(today, 6), 1),
      time: '15:00',
    },
    'CANCELLED',
  );
}

/** Minutes after the start of a shift at which other customers may have booked. */
const OFFSETS = [0, 60, 135, 240, 315, 390];

/** Other customers' appointments, two weeks back and forward, deterministic. */
function seedOtherBookings(seeding: Seeding, today: string) {
  const { staff } = seeding.state;
  for (let offset = -14; offset <= 14; offset += 1) {
    const day = shiftDay(today, offset);
    staff.forEach((member, staffIndex) => {
      const shift = worksOn(member, day);
      if (!member.active || !shift) return;
      OFFSETS.forEach((minutes, slotIndex) => {
        const seed = (offset + 20) * 7 + staffIndex * 3 + slotIndex;
        if (seed % 5 < 2) return; // about 60% busy
        const serviceId = member.serviceIds[seed % member.serviceIds.length];
        const customer = OTHER_CUSTOMERS[seed % OTHER_CUSTOMERS.length];
        if (!serviceId || !customer) return;
        const start = new Date(atTime(day, shift.startTime).getTime() + minutes * 60_000);
        addBooking(seeding, {
          customerId: String(20 + (seed % OTHER_CUSTOMERS.length)),
          serviceId,
          staffId: member.id,
          day,
          time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
        });
      });
    });
  }
}

/** Fresh demo data around `now`, signed out. */
export function createDemoState(now: Date): DemoState {
  const today = dayOf(now);
  const state: DemoState = {
    version: 1,
    seededOn: today,
    users: seedUsers(new Date(now.getTime() - 30 * 86_400_000).toISOString()),
    services: seedServices(),
    staff: seedStaff(),
    bookings: [],
    sessionUserId: null,
    nextId: 0,
  };
  const seeding: Seeding = { state, now, nextBookingId: 100 };
  seedCustomerBookings(seeding, today);
  seedOtherBookings(seeding, today);
  state.nextId = seeding.nextBookingId;
  settle(state, now);
  return state;
}

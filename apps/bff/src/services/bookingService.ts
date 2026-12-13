import type { BookingApi } from '../clients/bookingApi/client.js';
import { BookingApiError } from '../clients/bookingApi/errors.js';
import { nullIfNotFound, withPublicFallback } from './apiHelpers.js';
import {
  createBusinessZoneCache,
  dayIn,
  probeDay,
  type BusinessZoneCache,
} from './businessCalendar.js';
import { InvalidInputError } from './errors.js';
import { parseId, toBooking, toCheckout, toPage, validatePaging } from './mappers.js';
import type {
  AvailabilityArgs,
  AvailabilityModel,
  BookingCalendarModel,
  BookingModel,
  CheckoutModel,
  CreateBookingInputModel,
  PageModel,
  SlotModel,
} from './models.js';

export interface BookingService {
  /** The business time zone and today's date in it, for the date picker. */
  calendar(): Promise<BookingCalendarModel>;
  /** Free slots of one staff member, or of everyone who provides the service when none is given. */
  availability(args: AvailabilityArgs): Promise<AvailabilityModel>;
  createBooking(input: CreateBookingInputModel): Promise<BookingModel>;
  getBooking(id: string): Promise<BookingModel | null>;
  /** The signed-in customer's bookings, newest appointment first. */
  myBookings(args: { page: number; size: number }): Promise<PageModel<BookingModel>>;
  /** Cancels a booking that has not started; a paid booking is refunded in full. */
  cancelBooking(id: string): Promise<BookingModel>;
  /** The signed-in staff member's live bookings, ordered by start. At most 31 days. */
  staffSchedule(args: { from: string; to: string }): Promise<BookingModel[]>;
  startCheckout(bookingId: string): Promise<CheckoutModel>;
  /** Pays a booking through the fake provider (demo backends without Stripe keys). */
  completeFakePayment(bookingId: string): Promise<BookingModel>;
}

/** Wrong provider for the requested operation. Mapped to BAD_USER_INPUT. */
export class PaymentProviderError extends InvalidInputError {}

interface StaffRef {
  id: number;
  fullName: string;
}

/** booking-api has no "staff by service" endpoint; one page of active staff covers a salon. */
const STAFF_PAGE_SIZE = 100;
/** booking-api's limit for GET /api/staff/me/bookings. */
const MAX_SCHEDULE_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;
const FAKE_CHECKOUT_PATH = /\/api\/payments\/fake\/([^/?#]+)\/complete$/;

/** The date itself is checked by the LocalDate scalar; booking-api checks the zone id. */
function validateTimeZone(timeZone: string | null | undefined): void {
  if (timeZone != null && (timeZone.length === 0 || timeZone.length > 64)) {
    throw new InvalidInputError('Invalid time zone', {
      timeZone: 'must be an IANA time zone such as Europe/Chisinau',
    });
  }
}

/** One slot per start time; the earliest-listed staff member wins a tie. */
function mergeSlots(slotLists: SlotModel[][]): SlotModel[] {
  const byStart = new Map<number, SlotModel>();
  for (const slot of slotLists.flat()) {
    const key = Date.parse(slot.start);
    if (!byStart.has(key)) byStart.set(key, slot);
  }
  return [...byStart.entries()].sort(([a], [b]) => a - b).map(([, slot]) => slot);
}

/** The fake provider's checkout URL ends in /api/payments/fake/{sessionId}/complete. */
export function fakeSessionId(checkoutUrl: string): string {
  const match = FAKE_CHECKOUT_PATH.exec(checkoutUrl);
  if (!match?.[1]) {
    throw new BookingApiError(
      'booking-api returned an unexpected fake checkout URL',
      502,
      'invalid-response',
    );
  }
  return decodeURIComponent(match[1]);
}

function asError(reason: unknown): Error {
  return reason instanceof Error ? reason : new Error(String(reason));
}

/** Errors that only rule out one staff member when slots of everyone are merged. */
function skippableForAnyStaff(error: unknown): boolean {
  return error instanceof BookingApiError && (error.status === 400 || error.status === 404);
}

export interface BookingServiceOptions {
  /** Client without the session token, so public reads survive an expired session. */
  anonymousApi?: BookingApi | undefined;
  /** Shared across requests: the business zone rarely changes. */
  zoneCache?: BusinessZoneCache;
  now?: () => Date;
}

export function createBookingService(
  api: BookingApi,
  {
    anonymousApi,
    zoneCache = createBusinessZoneCache(),
    now = () => new Date(),
  }: BookingServiceOptions = {},
): BookingService {
  const publicRead = <T>(read: (client: BookingApi) => Promise<T>) =>
    withPublicFallback(read, api, anonymousApi);

  async function staffFor(serviceId: number): Promise<StaffRef[]> {
    const page = await publicRead((client) =>
      client.listStaff({ includeInactive: false, page: 0, size: STAFF_PAGE_SIZE }),
    );
    return page.content
      .filter((staff) => staff.services.some((service) => service.id === serviceId))
      .map(({ id, fullName }) => ({ id, fullName }));
  }

  async function staffById(staffId: number): Promise<StaffRef> {
    const { id, fullName } = await publicRead((client) => client.getStaff(staffId));
    return { id, fullName };
  }

  /** Asks booking-api for any service/staff pair's slots just to learn the business zone. */
  async function discoverZone(): Promise<string | null> {
    const page = await publicRead((client) =>
      client.listStaff({ includeInactive: false, page: 0, size: STAFF_PAGE_SIZE }),
    );
    const staff = page.content.find((member) => member.services.length > 0);
    const service = staff?.services[0];
    if (!staff || !service) return null;
    const day = await publicRead((client) =>
      client.getAvailability({ serviceId: service.id, staffId: staff.id, date: probeDay(now()) }),
    );
    return day.businessTimeZone;
  }

  return {
    async calendar() {
      let zone = zoneCache.get();
      if (!zone) {
        zone = await discoverZone();
        if (zone) zoneCache.set(zone);
      }
      // Without any staff there is nothing to book; UTC keeps the picker usable.
      const timeZone = zone ?? 'UTC';
      return { timeZone, today: dayIn(timeZone, now()) };
    },

    async availability(args) {
      validateTimeZone(args.timeZone);
      const serviceId = parseId(args.serviceId, 'serviceId');
      const staffList =
        args.staffId != null
          ? [await staffById(parseId(args.staffId, 'staffId'))]
          : await staffFor(serviceId);
      if (staffList.length === 0) {
        throw new InvalidInputError('Nobody provides this service yet', {
          serviceId: 'no staff member provides this service',
        });
      }

      const settled = await Promise.allSettled(
        staffList.map(async (staff) => {
          const day = await publicRead((client) =>
            client.getAvailability({
              serviceId,
              staffId: staff.id,
              date: args.date,
              timeZone: args.timeZone ?? undefined,
            }),
          );
          return { day, staff: { id: String(staff.id), fullName: staff.fullName } };
        }),
      );

      // With one chosen staff member every error counts. With everyone, a member who was
      // deactivated or reassigned meanwhile (400/404) is skipped; other errors still fail.
      const days = settled.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      );
      const failures = settled.flatMap((result) =>
        result.status === 'rejected' ? [asError(result.reason)] : [],
      );
      const fatal = failures.find(
        (reason) => args.staffId != null || !skippableForAnyStaff(reason),
      );
      if (fatal) throw fatal;
      const first = days[0];
      if (!first) throw failures[0] ?? new Error('unreachable: at least one staff member');
      zoneCache.set(first.day.businessTimeZone);
      return {
        date: first.day.date,
        timeZone: first.day.timeZone,
        businessTimeZone: first.day.businessTimeZone,
        durationMinutes: first.day.durationMinutes,
        slots: mergeSlots(
          days.map(({ day, staff }) =>
            day.slots.map((slot) => ({ start: slot.start, end: slot.end, staff })),
          ),
        ),
      };
    },

    async createBooking({ serviceId, staffId, startAt }) {
      return toBooking(
        await api.createBooking({
          serviceId: parseId(serviceId, 'serviceId'),
          staffId: parseId(staffId, 'staffId'),
          startAt,
        }),
      );
    },

    async getBooking(id) {
      const bookingId = parseId(id);
      const dto = await nullIfNotFound(() => api.getBooking(bookingId));
      return dto ? toBooking(dto) : null;
    },

    async myBookings({ page, size }) {
      validatePaging(page, size);
      return toPage(await api.listMyBookings({ page, size }), toBooking);
    },

    async staffSchedule({ from, to }) {
      const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
      if (days < 0 || days >= MAX_SCHEDULE_DAYS) {
        throw new InvalidInputError('Invalid schedule range', {
          to: `must be on or after from, and the range at most ${MAX_SCHEDULE_DAYS} days`,
        });
      }
      const bookings = await api.myStaffSchedule({ from, to });
      return bookings.map(toBooking).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    },

    async cancelBooking(id) {
      return toBooking(await api.cancelBooking(parseId(id)));
    },

    async startCheckout(bookingId) {
      return toCheckout(await api.startCheckout(parseId(bookingId, 'bookingId')));
    },

    async completeFakePayment(bookingId) {
      const id = parseId(bookingId, 'bookingId');
      const checkout = await api.startCheckout(id);
      if (checkout.provider !== 'FAKE') {
        throw new PaymentProviderError('This booking is paid through Stripe Checkout', {
          bookingId: 'is paid through Stripe Checkout',
        });
      }
      await api.completeFakeCheckout(fakeSessionId(checkout.checkoutUrl));
      return toBooking(await api.getBooking(id));
    },
  };
}

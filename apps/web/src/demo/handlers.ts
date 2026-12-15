import { delay, HttpResponse, type DefaultBodyType } from 'msw';
import { graphql, type GraphQLResponseBody } from 'msw/graphql';
import {
  AdminServiceQuery,
  AdminServicesQuery,
  AdminStaffListQuery,
  AdminStaffMemberQuery,
  CreateServiceMutation,
  CreateStaffMutation,
  DeactivateServiceMutation,
  DeactivateStaffMutation,
  ReplaceWorkingHoursMutation,
  UpdateServiceMutation,
  UpdateStaffMutation,
} from '../features/admin/api';
import { AskAssistantMutation } from '../features/assistant/api';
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
import { config } from '../config';
import { ServicesQuery } from '../features/catalog/api';
import { StaffScheduleQuery } from '../features/schedule/api';
import type { Role } from '../gql/graphql';
import { browserTimeZone } from '../lib/dates';
import { answerRequest } from './assistant';
import { freeSlots, isSlotFree, providersOf } from './availability';
import { dayOf, isLocalDay, shiftDay } from './calendar';
import type { DemoBooking, DemoService, DemoStaff, DemoState, DemoUser } from './model';
import { HOLD_MINUTES, settle, takeId } from './model';
import type { DemoStore } from './store';

export interface DemoHandlerOptions {
  store: DemoStore;
  /** The GraphQL endpoint the app calls. */
  url: string;
  now?: () => Date;
  /** Artificial delay per request, so loading states show as they would over a network. */
  latencyMs?: number;
}

// booking-api's PaymentService: a checkout page lives 31 minutes and is reused while it has at
// least MIN_REMAINING left; opening one extends the hold until 5 minutes after it closes.
const CHECKOUT_MINUTES = 31;
const CHECKOUT_MIN_REMAINING_MINUTES = 5;
const WEBHOOK_GRACE_MINUTES = 5;
const LOCAL_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (count: number) => count * 60_000;
const MAX_SCHEDULE_DAYS = 31;
const MAX_ASSISTANT_MESSAGE = 500;

/** A GraphQL error with the BFF's extensions.code (and fieldErrors for invalid input). */
class DemoError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

function fail(code: string, message: string, fieldErrors?: Record<string, string>): never {
  throw new DemoError(code, message, fieldErrors);
}

/** Adds the __typename a GraphQL server returns; urql's cache invalidates by it. */
function typed<N extends string, T extends object>(__typename: N, value: T): T & { __typename: N } {
  return { __typename, ...value };
}

interface Context {
  state: DemoState;
  now: Date;
  user: DemoUser | null;
}

function requireUser(context: Context, ...roles: Role[]): DemoUser {
  const { user } = context;
  if (!user) fail('UNAUTHENTICATED', 'Please sign in to continue.');
  if (roles.length > 0 && !roles.includes(user.role)) {
    fail('FORBIDDEN', 'You do not have permission to do this.');
  }
  return user;
}

function page<T, N extends string>(typename: N, all: readonly T[], index = 0, size = 20) {
  return typed(typename, {
    items: all.slice(index * size, (index + 1) * size),
    pageInfo: typed('PageInfo', {
      page: index,
      size,
      totalElements: all.length,
      totalPages: Math.ceil(all.length / size),
    }),
  });
}

function toUser(user: DemoUser) {
  return typed('User', {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    createdAt: user.createdAt,
  });
}

function toService(service: DemoService) {
  return typed('Service', { ...service });
}

function findService(state: DemoState, id: string): DemoService {
  return (
    state.services.find((item) => item.id === id) ?? fail('NOT_FOUND', `Service ${id} not found`)
  );
}

function findStaff(state: DemoState, id: string): DemoStaff {
  return (
    state.staff.find((item) => item.id === id) ?? fail('NOT_FOUND', `Staff member ${id} not found`)
  );
}

function staffRef(member: DemoStaff) {
  return typed('StaffRef', { id: member.id, fullName: member.fullName });
}

function toStaff(state: DemoState, member: DemoStaff) {
  return typed('Staff', {
    id: member.id,
    fullName: member.fullName,
    active: member.active,
    services: member.serviceIds.flatMap((id) => {
      const service = state.services.find((item) => item.id === id);
      return service
        ? [
            typed('ServiceSummary', {
              id: service.id,
              name: service.name,
              durationMinutes: service.durationMinutes,
            }),
          ]
        : [];
    }),
    workingHours: member.workingHours.map((hours) => typed('WorkingHours', { ...hours })),
  });
}

function toBooking(state: DemoState, booking: DemoBooking) {
  const service = findService(state, booking.serviceId);
  const member = findStaff(state, booking.staffId);
  const customer = state.users.find((user) => user.id === booking.customerId);
  return typed('Booking', {
    id: booking.id,
    status: booking.status,
    start: booking.start,
    end: booking.end,
    price: booking.price,
    currency: booking.currency,
    paymentDeadline: booking.paymentDeadline,
    createdAt: booking.createdAt,
    service: typed('BookingServiceRef', { id: service.id, name: service.name }),
    staff: staffRef(member),
    customer: typed('CustomerRef', {
      id: booking.customerId,
      fullName: customer?.fullName ?? 'Customer',
    }),
  });
}

/** The booking, if the user may see it: its customer, or any staff member or admin. */
function visibleBooking(context: Context, id: string): DemoBooking | null {
  const user = requireUser(context);
  const booking = context.state.bookings.find((item) => item.id === id);
  if (!booking) return null;
  return user.role === 'CUSTOMER' && booking.customerId !== user.id ? null : booking;
}

function ownBooking(context: Context, id: string): DemoBooking {
  const user = requireUser(context, 'CUSTOMER');
  const booking = context.state.bookings.find((item) => item.id === id);
  if (booking?.customerId !== user.id) fail('NOT_FOUND', `Booking ${id} not found`);
  return booking;
}

function assignable(state: DemoState, ids: readonly string[]): string[] {
  const inactive = ids.filter((id) => !state.services.find((item) => item.id === id)?.active);
  if (inactive.length > 0) {
    fail(
      'BAD_USER_INPUT',
      `Unknown or inactive services cannot be assigned: ${inactive.join(', ')}`,
      {
        serviceIds: 'contains unknown or inactive services',
      },
    );
  }
  return [...new Set(ids)];
}

function checkServiceName(state: DemoState, name: string, exceptId?: string) {
  const trimmed = name.trim();
  if (!trimmed) fail('BAD_USER_INPUT', 'Invalid service', { name: 'must not be blank' });
  const taken = state.services.some(
    (item) => item.id !== exceptId && item.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (taken) fail('CONFLICT', `A service named '${trimmed}' already exists`);
  return trimmed;
}

function emailTaken(state: DemoState, email: string) {
  return state.users.some((user) => user.email.toLowerCase() === email.trim().toLowerCase());
}

/**
 * MSW handlers that answer every GraphQL operation of the app from an in-browser copy of
 * booking-api's demo data, with the same rules and error codes as the BFF.
 */
export function createDemoHandlers(options: DemoHandlerOptions) {
  const { store, latencyMs = 0 } = options;
  const now = options.now ?? (() => new Date());
  const api = graphql.link(options.url);

  /** Runs one operation; mutations save the state they changed. */
  async function respond<T extends DefaultBodyType>(
    work: (context: Context) => T,
    mutates = false,
  ) {
    if (latencyMs > 0) await delay(latencyMs);
    const state = store.read();
    const context: Context = {
      state,
      now: now(),
      user: state.users.find((user) => user.id === state.sessionUserId) ?? null,
    };
    settle(state, context.now);
    try {
      const data = work(context);
      if (mutates) store.write(state);
      return HttpResponse.json<GraphQLResponseBody<T>>({ data });
    } catch (error) {
      if (!(error instanceof DemoError)) throw error;
      return HttpResponse.json<GraphQLResponseBody<never>>({
        data: null,
        errors: [
          {
            message: error.message,
            extensions: {
              code: error.code,
              ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
            },
          },
        ],
      });
    }
  }

  const auth = [
    api.query(MeQuery, () => respond(({ user }) => ({ me: user && toUser(user) }))),
    api.mutation(LoginMutation, ({ variables: { input } }) =>
      respond(({ state }) => {
        const user = state.users.find(
          (item) => item.email.toLowerCase() === input.email.trim().toLowerCase(),
        );
        const accepted =
          user &&
          (user.anyPassword || (user.password !== null && user.password === input.password));
        if (!accepted) fail('UNAUTHENTICATED', 'Invalid email or password');
        state.sessionUserId = user.id;
        return { login: toUser(user) };
      }, true),
    ),
    api.mutation(RegisterMutation, ({ variables: { input } }) =>
      respond(({ state, now: time }) => {
        if (emailTaken(state, input.email)) {
          fail('CONFLICT', 'An account with this email already exists');
        }
        const user: DemoUser = {
          id: takeId(state),
          email: input.email.trim(),
          password: null,
          anyPassword: true,
          fullName: input.fullName.trim(),
          role: 'CUSTOMER',
          createdAt: time.toISOString(),
          staffId: null,
        };
        state.users.push(user);
        state.sessionUserId = user.id;
        return { register: toUser(user) };
      }, true),
    ),
    api.mutation(LogoutMutation, () =>
      respond(({ state }) => {
        state.sessionUserId = null;
        return { logout: true };
      }, true),
    ),
  ];

  const catalog = [
    api.query(ServicesQuery, ({ variables }) =>
      respond(({ state }) => ({
        services: page(
          'ServicePage',
          state.services.filter((item) => item.active).map(toService),
          variables.page,
          variables.size,
        ),
      })),
    ),
    api.query(BookingStaffQuery, () =>
      respond(({ state }) => ({
        staff: page(
          'StaffPage',
          state.staff.filter((item) => item.active).map((item) => toStaff(state, item)),
          0,
          100,
        ),
      })),
    ),
  ];

  const admin = [
    api.query(AdminServicesQuery, ({ variables }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        return {
          services: page('ServicePage', context.state.services.map(toService), 0, variables.size),
        };
      }),
    ),
    api.query(AdminServiceQuery, ({ variables }) =>
      respond(({ state }) => {
        const service = state.services.find((item) => item.id === variables.id);
        return { service: service ? toService(service) : null };
      }),
    ),
    api.mutation(CreateServiceMutation, ({ variables: { input } }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const { state } = context;
        const service: DemoService = {
          id: takeId(state),
          name: checkServiceName(state, input.name),
          description: input.description?.trim() ? input.description.trim() : null,
          durationMinutes: input.durationMinutes,
          price: input.price,
          active: input.active ?? true,
        };
        state.services.push(service);
        return { createService: toService(service) };
      }, true),
    ),
    api.mutation(UpdateServiceMutation, ({ variables: { id, input } }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const service = findService(context.state, id);
        Object.assign(service, {
          name: checkServiceName(context.state, input.name, id),
          description: input.description?.trim() ? input.description.trim() : null,
          durationMinutes: input.durationMinutes,
          price: input.price,
          active: input.active ?? service.active,
        });
        return { updateService: toService(service) };
      }, true),
    ),
    api.mutation(DeactivateServiceMutation, ({ variables }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        findService(context.state, variables.id).active = false;
        return { deactivateService: true };
      }, true),
    ),
    api.query(AdminStaffListQuery, ({ variables }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const { state } = context;
        return {
          staff: page(
            'StaffPage',
            state.staff.map((item) => toStaff(state, item)),
            0,
            variables.size,
          ),
        };
      }),
    ),
    api.query(AdminStaffMemberQuery, ({ variables }) =>
      respond(({ state }) => {
        const member = state.staff.find((item) => item.id === variables.id);
        return { staffMember: member ? toStaff(state, member) : null };
      }),
    ),
    api.mutation(CreateStaffMutation, ({ variables: { input } }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const { state } = context;
        if (emailTaken(state, input.email)) {
          fail('CONFLICT', 'An account with this email already exists');
        }
        const member: DemoStaff = {
          id: takeId(state),
          fullName: input.fullName.trim(),
          active: true,
          serviceIds: assignable(state, input.serviceIds),
          workingHours: [],
        };
        state.staff.push(member);
        state.users.push({
          id: takeId(state),
          email: input.email.trim(),
          password: null,
          anyPassword: true,
          fullName: member.fullName,
          role: 'STAFF',
          createdAt: context.now.toISOString(),
          staffId: member.id,
        });
        return { createStaff: toStaff(state, member) };
      }, true),
    ),
    api.mutation(UpdateStaffMutation, ({ variables: { id, input } }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const { state } = context;
        const member = findStaff(state, id);
        Object.assign(member, {
          fullName: input.fullName.trim(),
          active: input.active,
          serviceIds: assignable(state, input.serviceIds),
        });
        return { updateStaff: toStaff(state, member) };
      }, true),
    ),
    api.mutation(DeactivateStaffMutation, ({ variables }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        findStaff(context.state, variables.id).active = false;
        return { deactivateStaff: true };
      }, true),
    ),
    api.mutation(ReplaceWorkingHoursMutation, ({ variables: { staffId, days } }) =>
      respond((context) => {
        requireUser(context, 'ADMIN');
        const member = findStaff(context.state, staffId);
        const list = Array.isArray(days) ? days : [days];
        const fieldErrors: Record<string, string> = {};
        list.forEach((day, index) => {
          if (!LOCAL_TIME.test(day.startTime) || !LOCAL_TIME.test(day.endTime)) {
            fieldErrors[`days[${index}]`] = 'times must be in HH:mm format';
          } else if (day.startTime >= day.endTime) {
            fieldErrors[`days[${index}]`] = 'start time must be before end time';
          }
        });
        if (Object.keys(fieldErrors).length > 0) {
          fail('BAD_USER_INPUT', 'Invalid working hours', fieldErrors);
        }
        if (new Set(list.map((day) => day.dayOfWeek)).size !== list.length) {
          fail('BAD_USER_INPUT', 'Each day of the week may appear only once');
        }
        member.workingHours = list.map((day) => ({ ...day }));
        return { replaceWorkingHours: toStaff(context.state, member) };
      }, true),
    ),
  ];

  const booking = [
    api.query(BookingCalendarQuery, () =>
      respond(({ now: time }) => ({
        bookingCalendar: typed('BookingCalendar', {
          timeZone: browserTimeZone(),
          today: dayOf(time),
        }),
      })),
    ),
    api.query(AvailabilityQuery, ({ variables }) =>
      respond(({ state, now: time }) => {
        if (!isLocalDay(variables.date)) {
          fail('BAD_USER_INPUT', 'Invalid date', { date: 'must be a date such as 2026-12-14' });
        }
        const service = findService(state, variables.serviceId);
        if (variables.staffId != null) findStaff(state, variables.staffId);
        else if (providersOf(state, service.id).length === 0) {
          // As the BFF answers: there is nobody whose availability could be asked for.
          fail('BAD_USER_INPUT', 'Nobody provides this service yet', {
            serviceId: 'no staff member provides this service',
          });
        }
        const zone = browserTimeZone();
        const slots = freeSlots(state, {
          service,
          staffId: variables.staffId ?? null,
          day: variables.date,
          now: time,
        });
        return {
          availability: typed('Availability', {
            date: variables.date,
            timeZone: variables.timeZone ?? zone,
            businessTimeZone: zone,
            durationMinutes: service.durationMinutes,
            slots: slots.map((slot) =>
              typed('Slot', {
                start: slot.start.toISOString(),
                end: slot.end.toISOString(),
                staff: staffRef(slot.staff),
              }),
            ),
          }),
        };
      }),
    ),
    api.mutation(CreateBookingMutation, ({ variables: { input } }) =>
      respond((context) => {
        const user = requireUser(context, 'CUSTOMER');
        const { state, now: time } = context;
        const service = findService(state, input.serviceId);
        const member = findStaff(state, input.staffId);
        if (!providersOf(state, service.id, member.id).length) {
          fail('BAD_USER_INPUT', `${member.fullName} does not provide ${service.name}`);
        }
        const start = new Date(input.startAt);
        if (Number.isNaN(start.getTime())) {
          fail('BAD_USER_INPUT', 'Invalid start', { startAt: 'must be a date-time' });
        }
        if (!isSlotFree(state, { service, staffId: member.id, start, now: time })) {
          fail('CONFLICT', 'This slot is no longer available. Please pick another time.');
        }
        const created: DemoBooking = {
          id: takeId(state),
          customerId: user.id,
          serviceId: service.id,
          staffId: member.id,
          start: start.toISOString(),
          end: new Date(start.getTime() + service.durationMinutes * 60_000).toISOString(),
          price: service.price,
          currency: config.currency,
          status: 'PENDING_PAYMENT',
          paymentDeadline: new Date(time.getTime() + HOLD_MINUTES * 60_000).toISOString(),
          createdAt: time.toISOString(),
        };
        state.bookings.push(created);
        return { createBooking: toBooking(state, created) };
      }, true),
    ),
    api.query(BookingQuery, ({ variables }) =>
      respond((context) => {
        const found = visibleBooking(context, variables.id);
        return { booking: found ? toBooking(context.state, found) : null };
      }),
    ),
    api.query(MyBookingsQuery, ({ variables }) =>
      respond((context) => {
        const user = requireUser(context, 'CUSTOMER');
        const { state } = context;
        const mine = state.bookings
          .filter((item) => item.customerId === user.id)
          .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
          .map((item) => toBooking(state, item));
        return { myBookings: page('BookingPage', mine, 0, variables.size) };
      }),
    ),
    api.mutation(CancelBookingMutation, ({ variables }) =>
      respond((context) => {
        const user = requireUser(context, 'CUSTOMER', 'ADMIN');
        const { state, now: time } = context;
        const found =
          user.role === 'ADMIN'
            ? state.bookings.find((item) => item.id === variables.id)
            : ownBooking(context, variables.id);
        if (!found) fail('NOT_FOUND', `Booking ${variables.id} not found`);
        if (found.status !== 'PENDING_PAYMENT' && found.status !== 'CONFIRMED') {
          fail(
            'CONFLICT',
            `A ${found.status.toLowerCase().replace('_', ' ')} booking cannot be cancelled`,
          );
        }
        if (Date.parse(found.start) <= time.getTime()) {
          fail('CONFLICT', 'The booking has already started and cannot be cancelled');
        }
        found.status = 'CANCELLED';
        found.paymentDeadline = null;
        return { cancelBooking: toBooking(state, found) };
      }, true),
    ),
    api.query(StaffScheduleQuery, ({ variables: { from, to } }) =>
      respond((context) => {
        const user = requireUser(context, 'STAFF');
        const { state } = context;
        if (!user.staffId) fail('NOT_FOUND', `Staff member for user ${user.id} not found`);
        if (
          !isLocalDay(from) ||
          !isLocalDay(to) ||
          to < from ||
          to > shiftDay(from, MAX_SCHEDULE_DAYS - 1)
        ) {
          fail('BAD_USER_INPUT', `The range must cover 1 to ${MAX_SCHEDULE_DAYS} days`, {
            to: `must be on or after from, and the range at most ${MAX_SCHEDULE_DAYS} days`,
          });
        }
        const items = state.bookings
          .filter((item) => {
            const day = dayOf(new Date(item.start));
            return (
              item.staffId === user.staffId &&
              item.status !== 'CANCELLED' &&
              day >= from &&
              day <= to
            );
          })
          .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
          .map((item) => toBooking(state, item));
        return { myStaffSchedule: items };
      }),
    ),
    api.mutation(StartCheckoutMutation, ({ variables }) =>
      respond((context) => {
        const found = ownBooking(context, variables.bookingId);
        if (found.status !== 'PENDING_PAYMENT' || !found.paymentDeadline) {
          fail(
            'CONFLICT',
            `Only a booking awaiting payment can be paid; this one is ${found.status}`,
          );
        }
        const time = context.now.getTime();
        const open =
          found.checkoutExpiresAt &&
          Date.parse(found.checkoutExpiresAt) > time + minutes(CHECKOUT_MIN_REMAINING_MINUTES);
        if (!open) {
          const closes = time + minutes(CHECKOUT_MINUTES);
          found.checkoutExpiresAt = new Date(closes).toISOString();
          const holdUntil = new Date(closes + minutes(WEBHOOK_GRACE_MINUTES)).toISOString();
          if (holdUntil > found.paymentDeadline) found.paymentDeadline = holdUntil;
        }
        const expiresAt = found.checkoutExpiresAt ?? found.paymentDeadline;
        return {
          startCheckout: typed('Checkout', {
            bookingId: found.id,
            provider: 'FAKE' as const,
            status: 'PENDING' as const,
            amount: found.price,
            currency: found.currency,
            checkoutUrl: null,
            expiresAt,
          }),
        };
      }, true),
    ),
    api.mutation(CompleteFakePaymentMutation, ({ variables }) =>
      respond((context) => {
        const found = ownBooking(context, variables.bookingId);
        if (found.status !== 'PENDING_PAYMENT') {
          fail('CONFLICT', 'Only a booking awaiting payment can be paid');
        }
        found.status = 'CONFIRMED';
        found.paymentDeadline = null;
        return { completeFakePayment: toBooking(context.state, found) };
      }, true),
    ),
  ];

  const assistant = [
    api.mutation(AskAssistantMutation, ({ variables: { message } }) =>
      respond((context) => {
        requireUser(context);
        const text = message.trim();
        if (!text) fail('BAD_USER_INPUT', 'Invalid request', { message: 'must not be blank' });
        if (text.length > MAX_ASSISTANT_MESSAGE) {
          fail('BAD_USER_INPUT', 'Invalid request', {
            message: `must be at most ${MAX_ASSISTANT_MESSAGE} characters`,
          });
        }
        const answer = answerRequest(context.state, text, context.now);
        return {
          askAssistant: typed('AssistantAnswer', {
            ...answer,
            interpretation: typed('AssistantInterpretation', {
              ...answer.interpretation,
              service: answer.interpretation.service
                ? typed('BookingServiceRef', answer.interpretation.service)
                : null,
              staff: answer.interpretation.staff
                ? typed('StaffRef', answer.interpretation.staff)
                : null,
            }),
            suggestions: answer.suggestions.map((suggestion) =>
              typed('AssistantSuggestion', {
                ...suggestion,
                staff: typed('StaffRef', suggestion.staff),
              }),
            ),
          }),
        };
      }),
    ),
  ];

  return [...auth, ...catalog, ...admin, ...booking, ...assistant];
}

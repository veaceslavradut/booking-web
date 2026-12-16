import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from '../generated/booking-api.js';
import { BookingApiError, httpError, transportError } from './errors.js';

type Schemas = components['schemas'];

export type AuthDto = Schemas['AuthResponse'];
export type UserDto = Schemas['UserResponse'];
export type LoginDto = Schemas['LoginRequest'];
export type RegisterDto = Schemas['RegisterRequest'];
export type ServiceDto = Schemas['ServiceOfferingResponse'];
export type ServiceRequestDto = Schemas['ServiceOfferingRequest'];
export type ServicePageDto = Schemas['PageResponseServiceOfferingResponse'];
export type StaffDto = Schemas['StaffResponse'];
export type StaffPageDto = Schemas['PageResponseStaffResponse'];
export type CreateStaffDto = Schemas['CreateStaffRequest'];
export type UpdateStaffDto = Schemas['UpdateStaffRequest'];
export type WeeklyScheduleDto = Schemas['WeeklyScheduleRequest'];
export type AvailabilityDto = Schemas['AvailabilityResponse'];
export type BookingDto = Schemas['BookingResponse'];
export type CreateBookingDto = Schemas['CreateBookingRequest'];
export type CheckoutDto = Schemas['CheckoutResponse'];
export type BookingPageDto = Schemas['PageResponseBookingResponse'];
export type AssistantRequestDto = Schemas['AssistantRequest'];
export type AssistantResponseDto = Schemas['AssistantResponse'];

export interface AvailabilityQuery {
  serviceId: number;
  staffId: number;
  /** Business calendar day, "YYYY-MM-DD". */
  date: string;
  /** IANA zone to express the slots in; booking-api defaults to the business zone. */
  timeZone?: string | undefined;
}

export interface ListQuery {
  includeInactive: boolean;
  page: number;
  size: number;
}

/** booking-api operations used by the BFF. Bound to one caller (token + client IP). */
export interface BookingApi {
  login(body: LoginDto): Promise<AuthDto>;
  register(body: RegisterDto): Promise<UserDto>;
  me(): Promise<UserDto>;
  listServices(query: ListQuery): Promise<ServicePageDto>;
  getService(id: number): Promise<ServiceDto>;
  createService(body: ServiceRequestDto): Promise<ServiceDto>;
  updateService(id: number, body: ServiceRequestDto): Promise<ServiceDto>;
  deactivateService(id: number): Promise<void>;
  listStaff(query: ListQuery): Promise<StaffPageDto>;
  getStaff(id: number): Promise<StaffDto>;
  createStaff(body: CreateStaffDto): Promise<StaffDto>;
  updateStaff(id: number, body: UpdateStaffDto): Promise<StaffDto>;
  deactivateStaff(id: number): Promise<void>;
  replaceWorkingHours(staffId: number, body: WeeklyScheduleDto): Promise<StaffDto>;
  getAvailability(query: AvailabilityQuery): Promise<AvailabilityDto>;
  createBooking(body: CreateBookingDto): Promise<BookingDto>;
  getBooking(id: number): Promise<BookingDto>;
  /** The caller's bookings, newest appointment first. */
  listMyBookings(query: { page: number; size: number }): Promise<BookingPageDto>;
  cancelBooking(id: number): Promise<BookingDto>;
  /** Live bookings of the staff member linked to the caller, business days from..to inclusive. */
  myStaffSchedule(query: { from: string; to: string }): Promise<BookingDto[]>;
  /** Opens a checkout for the booking, or returns the one that is still open. */
  startCheckout(bookingId: number): Promise<CheckoutDto>;
  /** Fake provider only: simulates a successful payment of the checkout session. */
  completeFakeCheckout(sessionId: string): Promise<CheckoutDto>;
  /** Free slots matching a free-text request; rate limited per user (429). */
  askAssistant(body: AssistantRequestDto): Promise<AssistantResponseDto>;
}

export interface CallerContext {
  /** booking-api JWT of the signed-in user. */
  token?: string | undefined;
  /** Browser IP, forwarded so booking-api rate limits per user rather than per BFF. */
  clientIp?: string | undefined;
  /** Called when booking-api rejects the token, before the error is thrown. */
  onUnauthorized?: (() => Promise<void>) | undefined;
}

export interface BookingApiFactory {
  forCaller(caller: CallerContext): BookingApi;
}

export interface BookingApiOptions {
  baseUrl: string;
  timeoutMs: number;
  fetch?: (request: Request) => Promise<Response>;
  /** openapi-fetch middleware, e.g. metrics. */
  middleware?: Middleware[];
}

interface FetchResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

export function createBookingApi(options: BookingApiOptions): BookingApiFactory {
  const client = createClient<paths>({
    baseUrl: options.baseUrl,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });
  if (options.middleware?.length) client.use(...options.middleware);

  return {
    forCaller(caller) {
      const init = () => {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (caller.token) headers.Authorization = `Bearer ${caller.token}`;
        if (caller.clientIp) headers['X-Forwarded-For'] = caller.clientIp;
        return { headers, signal: AbortSignal.timeout(options.timeoutMs) };
      };

      async function send<T>(request: () => Promise<FetchResult<T>>): Promise<FetchResult<T>> {
        let result: FetchResult<T>;
        try {
          result = await request();
        } catch (cause) {
          throw transportError(cause);
        }
        if (!result.response.ok) {
          if (result.response.status === 401 && caller.token && caller.onUnauthorized) {
            await caller.onUnauthorized();
          }
          throw httpError(result.response.status, result.error);
        }
        return result;
      }

      async function json<T>(request: () => Promise<FetchResult<T>>): Promise<T> {
        const { data, response } = await send(request);
        if (data === undefined) {
          throw new BookingApiError(
            `booking-api returned an empty body (HTTP ${response.status})`,
            502,
            'invalid-response',
          );
        }
        return data;
      }

      async function empty(request: () => Promise<FetchResult<unknown>>): Promise<void> {
        await send(request);
      }

      const byId = (id: number) => ({ params: { path: { id } } });

      return {
        login: (body) => json(() => client.POST('/api/auth/login', { ...init(), body })),
        register: (body) => json(() => client.POST('/api/auth/register', { ...init(), body })),
        me: () => json(() => client.GET('/api/users/me', init())),
        listServices: (query) =>
          json(() => client.GET('/api/services', { ...init(), params: { query } })),
        getService: (id) =>
          json(() => client.GET('/api/services/{id}', { ...init(), ...byId(id) })),
        createService: (body) => json(() => client.POST('/api/services', { ...init(), body })),
        updateService: (id, body) =>
          json(() => client.PUT('/api/services/{id}', { ...init(), ...byId(id), body })),
        deactivateService: (id) =>
          empty(() => client.DELETE('/api/services/{id}', { ...init(), ...byId(id) })),
        listStaff: (query) =>
          json(() => client.GET('/api/staff', { ...init(), params: { query } })),
        getStaff: (id) => json(() => client.GET('/api/staff/{id}', { ...init(), ...byId(id) })),
        createStaff: (body) => json(() => client.POST('/api/staff', { ...init(), body })),
        updateStaff: (id, body) =>
          json(() => client.PUT('/api/staff/{id}', { ...init(), ...byId(id), body })),
        deactivateStaff: (id) =>
          empty(() => client.DELETE('/api/staff/{id}', { ...init(), ...byId(id) })),
        replaceWorkingHours: (staffId, body) =>
          json(() =>
            client.PUT('/api/staff/{id}/working-hours', { ...init(), ...byId(staffId), body }),
          ),
        getAvailability: ({ timeZone, ...query }) =>
          json(() =>
            client.GET('/api/availability', {
              ...init(),
              params: { query: { ...query, ...(timeZone ? { timeZone } : {}) } },
            }),
          ),
        createBooking: (body) => json(() => client.POST('/api/bookings', { ...init(), body })),
        getBooking: (id) =>
          json(() => client.GET('/api/bookings/{id}', { ...init(), ...byId(id) })),
        listMyBookings: (query) =>
          json(() =>
            client.GET('/api/bookings/me', {
              ...init(),
              params: { query: { ...query, sort: ['startAt,DESC'] } },
            }),
          ),
        myStaffSchedule: (query) =>
          json(() => client.GET('/api/staff/me/bookings', { ...init(), params: { query } })),
        cancelBooking: (id) =>
          json(() => client.POST('/api/bookings/{id}/cancel', { ...init(), ...byId(id) })),
        startCheckout: (bookingId) =>
          json(() => client.POST('/api/bookings/{id}/payment', { ...init(), ...byId(bookingId) })),
        completeFakeCheckout: (sessionId) =>
          json(() =>
            client.POST('/api/payments/fake/{sessionId}/complete', {
              ...init(),
              params: { path: { sessionId } },
            }),
          ),
        askAssistant: (body) => json(() => client.POST('/api/assistant/book', { ...init(), body })),
      };
    },
  };
}

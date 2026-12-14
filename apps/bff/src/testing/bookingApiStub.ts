import { vi } from 'vitest';
import type {
  AssistantResponseDto,
  AuthDto,
  AvailabilityDto,
  BookingDto,
  CheckoutDto,
  BookingApi,
  BookingApiFactory,
  CallerContext,
  ServiceDto,
  StaffDto,
  UserDto,
} from '../clients/bookingApi/client.js';
import { BookingApiError } from '../clients/bookingApi/errors.js';

export const userDto = (overrides: Partial<UserDto> = {}): UserDto => ({
  id: 4,
  email: 'customer@booking.local',
  fullName: 'Demo Customer',
  role: 'CUSTOMER',
  createdAt: '2026-12-13T14:25:04Z',
  ...overrides,
});

export const authDto = (overrides: Partial<AuthDto> = {}): AuthDto => ({
  accessToken: 'jwt-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  ...overrides,
});

export const serviceDto = (overrides: Partial<ServiceDto> = {}): ServiceDto => ({
  id: 1,
  name: 'Haircut',
  description: 'Wash, cut and style.',
  durationMinutes: 45,
  price: 30,
  active: true,
  ...overrides,
});

export const staffDto = (overrides: Partial<StaffDto> = {}): StaffDto => ({
  id: 1,
  fullName: 'Anna Novak',
  active: true,
  services: [{ id: 1, name: 'Haircut', durationMinutes: 45 }],
  workingHours: [{ dayOfWeek: 'MONDAY', startTime: '09:00:00', endTime: '17:00:00' }],
  ...overrides,
});

export const availabilityDto = (overrides: Partial<AvailabilityDto> = {}): AvailabilityDto => ({
  serviceId: 1,
  staffId: 1,
  date: '2026-12-14',
  businessTimeZone: 'Europe/Chisinau',
  timeZone: 'Europe/Chisinau',
  durationMinutes: 45,
  slots: [
    { start: '2026-12-14T09:00:00+02:00', end: '2026-12-14T09:45:00+02:00' },
    { start: '2026-12-14T09:15:00+02:00', end: '2026-12-14T10:00:00+02:00' },
  ],
  ...overrides,
});

export const bookingDto = (overrides: Partial<BookingDto> = {}): BookingDto => ({
  id: 7,
  status: 'PENDING_PAYMENT',
  serviceId: 1,
  serviceName: 'Haircut',
  staffId: 1,
  staffName: 'Anna Novak',
  customerId: 4,
  customerName: 'Demo Customer',
  start: '2026-12-14T09:00:00+02:00',
  end: '2026-12-14T09:45:00+02:00',
  price: 30,
  currency: 'eur',
  paymentDeadline: '2026-12-13T14:40:00Z',
  createdAt: '2026-12-13T14:25:00Z',
  ...overrides,
});

export const checkoutDto = (overrides: Partial<CheckoutDto> = {}): CheckoutDto => ({
  paymentId: 3,
  bookingId: 7,
  provider: 'FAKE',
  status: 'PENDING',
  amount: 30,
  currency: 'eur',
  checkoutUrl: 'http://localhost:8080/api/payments/fake/fake_cs_abc-123/complete',
  expiresAt: '2026-12-13T15:25:00Z',
  ...overrides,
});

export const httpFailure = (
  status: number,
  detail = `HTTP ${status}`,
  errors?: Record<string, string>,
) => new BookingApiError(detail, status, 'http', { status, detail, ...(errors ? { errors } : {}) });

export const assistantDto = (
  overrides: Partial<AssistantResponseDto> = {},
): AssistantResponseDto => ({
  interpretedBy: 'rules',
  interpretation: {
    serviceId: 1,
    serviceName: 'Haircut',
    staffId: 1,
    staffName: 'Anna Novak',
    date: '2026-12-18',
    earliest: '18:00:00',
    latest: '20:00:00',
  },
  message: 'Here are the first free slots that match your request.',
  suggestions: [
    {
      serviceId: 1,
      staffId: 1,
      staffName: 'Anna Novak',
      start: '2026-12-18T18:00:00+02:00',
      end: '2026-12-18T18:45:00+02:00',
    },
  ],
  ...overrides,
});

/** A BookingApi whose methods reject unless a test provides them. */
export function stubBookingApi(overrides: Partial<BookingApi> = {}): BookingApi {
  const notStubbed = (name: string) =>
    vi.fn(() => Promise.reject(new Error(`BookingApi.${name} was not stubbed`)));
  return {
    login: notStubbed('login'),
    register: notStubbed('register'),
    me: notStubbed('me'),
    listServices: notStubbed('listServices'),
    getService: notStubbed('getService'),
    createService: notStubbed('createService'),
    updateService: notStubbed('updateService'),
    deactivateService: notStubbed('deactivateService'),
    listStaff: notStubbed('listStaff'),
    getStaff: notStubbed('getStaff'),
    createStaff: notStubbed('createStaff'),
    updateStaff: notStubbed('updateStaff'),
    deactivateStaff: notStubbed('deactivateStaff'),
    replaceWorkingHours: notStubbed('replaceWorkingHours'),
    getAvailability: notStubbed('getAvailability'),
    createBooking: notStubbed('createBooking'),
    getBooking: notStubbed('getBooking'),
    listMyBookings: notStubbed('listMyBookings'),
    cancelBooking: notStubbed('cancelBooking'),
    myStaffSchedule: notStubbed('myStaffSchedule'),
    startCheckout: notStubbed('startCheckout'),
    completeFakeCheckout: notStubbed('completeFakeCheckout'),
    askAssistant: notStubbed('askAssistant'),
    ...overrides,
  };
}

/** Factory that builds the api per caller, so tests can react to the token a request carries. */
export function stubBookingApiFactory(build: (caller: CallerContext) => Partial<BookingApi>) {
  const callers: CallerContext[] = [];
  const factory: BookingApiFactory = {
    forCaller(caller) {
      callers.push(caller);
      return stubBookingApi(build(caller));
    },
  };
  return { factory, callers };
}

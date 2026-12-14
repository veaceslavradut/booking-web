// Models the services return. They mirror the GraphQL schema; the generated resolver types
// check at compile time that resolvers can return them unchanged.

export type Role = 'ADMIN' | 'STAFF' | 'CUSTOMER';
export type DayOfWeek =
  'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export interface UserModel {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  createdAt: string;
}

export interface ServiceModel {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  /** Two-decimal string, e.g. "30.00". */
  price: string;
  active: boolean;
}

export interface WorkingHoursModel {
  dayOfWeek: DayOfWeek;
  /** "HH:mm" */
  startTime: string;
  /** "HH:mm" */
  endTime: string;
}

export interface StaffModel {
  id: string;
  fullName: string;
  active: boolean;
  services: { id: string; name: string; durationMinutes: number }[];
  workingHours: WorkingHoursModel[];
}

export interface PageInfoModel {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PageModel<T> {
  items: T[];
  pageInfo: PageInfoModel;
}

export interface ListArgs {
  includeInactive: boolean;
  page: number;
  size: number;
}

export interface ServiceInputModel {
  name: string;
  description?: string | null | undefined;
  durationMinutes: number;
  /** Validated decimal string from the Decimal scalar. */
  price: string;
  active?: boolean | null | undefined;
}

export interface CreateStaffInputModel {
  email: string;
  password: string;
  fullName: string;
  serviceIds: readonly string[];
}

export interface UpdateStaffInputModel {
  fullName: string;
  active: boolean;
  serviceIds: readonly string[];
}

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type PaymentProvider = 'STRIPE' | 'FAKE';
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED' | 'REFUNDED';

export interface StaffRefModel {
  id: string;
  fullName: string;
}

export interface SlotModel {
  /** ISO-8601 with the offset of the requested zone. */
  start: string;
  end: string;
  staff: StaffRefModel;
}

export interface AvailabilityModel {
  date: string;
  /** Zone the slot times are expressed in. */
  timeZone: string;
  /** Zone of the business calendar that `date` refers to. */
  businessTimeZone: string;
  durationMinutes: number;
  slots: SlotModel[];
}

export interface AvailabilityArgs {
  serviceId: string;
  /** null or undefined: any staff member who provides the service. */
  staffId?: string | null | undefined;
  date: string;
  timeZone?: string | null | undefined;
}

export interface BookingModel {
  id: string;
  status: BookingStatus;
  service: { id: string; name: string };
  staff: StaffRefModel;
  customer: { id: string; fullName: string };
  start: string;
  end: string;
  /** Two-decimal string, fixed when the booking was made. */
  price: string;
  /** ISO 4217, upper case. */
  currency: string;
  /** Until when an unpaid booking holds its slot; null once paid or cancelled. */
  paymentDeadline: string | null;
  createdAt: string;
}

export interface CreateBookingInputModel {
  serviceId: string;
  staffId: string;
  startAt: string;
}

export interface CheckoutModel {
  bookingId: string;
  provider: PaymentProvider;
  status: PaymentStatus;
  amount: string;
  currency: string;
  /** Stripe's hosted payment page. Null for the fake provider, which is paid through the API. */
  checkoutUrl: string | null;
  expiresAt: string;
}

export interface BookingCalendarModel {
  /** IANA zone of the business calendar. */
  timeZone: string;
  /** Today in that zone, "YYYY-MM-DD". */
  today: string;
}

export type AssistantInterpreter = 'AI' | 'RULES';

export interface AssistantAnswerModel {
  interpretedBy: AssistantInterpreter;
  interpretation: {
    service: { id: string; name: string } | null;
    staff: StaffRefModel | null;
    date: string | null;
    earliest: string | null;
    latest: string | null;
  };
  message: string;
  suggestions: {
    serviceId: string;
    staff: StaffRefModel;
    start: string;
    end: string;
  }[];
}

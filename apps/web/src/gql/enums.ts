export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** ISO-8601 instant in UTC, e.g. "2026-12-13T14:25:04Z". */
  DateTime: { input: unknown; output: unknown; }
  /** Money amount as a string with two fraction digits, e.g. "30.00". Never a float. */
  Decimal: { input: unknown; output: unknown; }
  /** Calendar date without a time zone, "YYYY-MM-DD". */
  LocalDate: { input: unknown; output: unknown; }
  /** Wall-clock time in 24-hour "HH:mm" format, e.g. "09:30". */
  LocalTime: { input: unknown; output: unknown; }
};

export type AssistantAnswer = {
  __typename?: 'AssistantAnswer';
  interpretation: AssistantInterpretation;
  interpretedBy: AssistantInterpreter;
  /** A short explanation for the customer, e.g. what is missing from the request. */
  message: Scalars['String']['output'];
  /** Up to 10 free slots, earliest first; empty when the request is incomplete or nothing is free. */
  suggestions: Array<AssistantSuggestion>;
};

/** How the assistant understood the request. Null fields were not given or not found. */
export type AssistantInterpretation = {
  __typename?: 'AssistantInterpretation';
  /** Requested day of the business calendar. */
  date?: Maybe<Scalars['LocalDate']['output']>;
  /** Start no earlier than this, business time zone. */
  earliest?: Maybe<Scalars['LocalTime']['output']>;
  /** End no later than this, business time zone. */
  latest?: Maybe<Scalars['LocalTime']['output']>;
  service?: Maybe<BookingServiceRef>;
  staff?: Maybe<StaffRef>;
};

/** Which parser read an assistant request. */
export type AssistantInterpreter =
  /** Claude, when booking-api has an Anthropic API key. */
  | 'AI'
  /** booking-api's rule-based parser: without an API key, or when the AI call failed. */
  | 'RULES';

/** A free slot that matches the request; book it with createBooking. */
export type AssistantSuggestion = {
  __typename?: 'AssistantSuggestion';
  end: Scalars['DateTime']['output'];
  serviceId: Scalars['ID']['output'];
  staff: StaffRef;
  /** Start with the UTC offset of the requested time zone. */
  start: Scalars['DateTime']['output'];
};

export type Availability = {
  __typename?: 'Availability';
  /** Time zone of the business calendar. */
  businessTimeZone: Scalars['String']['output'];
  /** Day of the business calendar. */
  date: Scalars['LocalDate']['output'];
  durationMinutes: Scalars['Int']['output'];
  /** Free slots, ordered by start; one per start time. */
  slots: Array<Slot>;
  /** Time zone the slot times are expressed in. */
  timeZone: Scalars['String']['output'];
};

export type Booking = {
  __typename?: 'Booking';
  createdAt: Scalars['DateTime']['output'];
  /** ISO 4217 code, e.g. EUR. */
  currency: Scalars['String']['output'];
  customer: CustomerRef;
  end: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  /** Until when an unpaid booking holds its slot; null once paid or cancelled. */
  paymentDeadline?: Maybe<Scalars['DateTime']['output']>;
  /** Price fixed when the booking was made. */
  price: Scalars['Decimal']['output'];
  service: BookingServiceRef;
  staff: StaffRef;
  start: Scalars['DateTime']['output'];
  status: BookingStatus;
};

export type BookingCalendar = {
  __typename?: 'BookingCalendar';
  /** IANA time zone of the business calendar, e.g. Europe/Chisinau. */
  timeZone: Scalars['String']['output'];
  /** Today in the business calendar: the first day that can be booked. */
  today: Scalars['LocalDate']['output'];
};

export type BookingPage = {
  __typename?: 'BookingPage';
  items: Array<Booking>;
  pageInfo: PageInfo;
};

export type BookingServiceRef = {
  __typename?: 'BookingServiceRef';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type BookingStatus =
  | 'CANCELLED'
  | 'COMPLETED'
  | 'CONFIRMED'
  /** Created and holding the slot until paymentDeadline. */
  | 'PENDING_PAYMENT';

export type Checkout = {
  __typename?: 'Checkout';
  amount: Scalars['Decimal']['output'];
  bookingId: Scalars['ID']['output'];
  /** Stripe's hosted payment page; send the browser there. Null for the FAKE provider. */
  checkoutUrl?: Maybe<Scalars['String']['output']>;
  currency: Scalars['String']['output'];
  expiresAt: Scalars['DateTime']['output'];
  provider: PaymentProvider;
  status: PaymentStatus;
};

export type CreateBookingInput = {
  serviceId: Scalars['ID']['input'];
  staffId: Scalars['ID']['input'];
  /** Must be the start of a slot returned by availability. */
  startAt: Scalars['DateTime']['input'];
};

export type CreateStaffInput = {
  email: Scalars['String']['input'];
  fullName: Scalars['String']['input'];
  password: Scalars['String']['input'];
  serviceIds: Array<Scalars['ID']['input']>;
};

export type CustomerRef = {
  __typename?: 'CustomerRef';
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
};

export type DayOfWeek =
  | 'FRIDAY'
  | 'MONDAY'
  | 'SATURDAY'
  | 'SUNDAY'
  | 'THURSDAY'
  | 'TUESDAY'
  | 'WEDNESDAY';

/**
 * Values of extensions.code on errors returned by this API. Not used as a field type; it
 * documents the contract so clients can generate a type for it.
 */
export type ErrorCode =
  /** booking-api is unreachable or timed out. Retrying later may help. */
  | 'BACKEND_UNAVAILABLE'
  /** Invalid input. extensions.fieldErrors maps field names to messages when available. */
  | 'BAD_USER_INPUT'
  /** The operation conflicts with the current state, e.g. a slot that was just taken. */
  | 'CONFLICT'
  /** The signed-in user's role may not perform this operation. */
  | 'FORBIDDEN'
  | 'INTERNAL_SERVER_ERROR'
  | 'NOT_FOUND'
  /** register created the account, but signing in afterwards failed. Ask the user to sign in. */
  | 'SIGN_IN_REQUIRED'
  | 'TOO_MANY_REQUESTS'
  /** Wrong credentials, or the session is missing or expired. */
  | 'UNAUTHENTICATED';

export type LoginInput = {
  email: Scalars['String']['input'];
  password: Scalars['String']['input'];
};

export type Mutation = {
  __typename?: 'Mutation';
  /**
   * Suggests free slots for a plain-English request such as "Haircut on Friday after 6pm with
   * Anna" (signed-in users). Times in the request are read in the business time zone; timeZone
   * (IANA) sets the zone of the suggested times. TOO_MANY_REQUESTS when asked too often.
   */
  askAssistant: AssistantAnswer;
  /**
   * Cancels a booking that has not started yet (its CUSTOMER or an ADMIN). A paid booking is
   * refunded in full; an unpaid one releases its slot. CONFLICT if it cannot be cancelled.
   */
  cancelBooking: Booking;
  /** Pays an unpaid booking with the FAKE provider and returns the updated booking (CUSTOMER). */
  completeFakePayment: Booking;
  /** Books a slot (CUSTOMER). The booking starts as PENDING_PAYMENT and holds the slot. */
  createBooking: Booking;
  createService: Service;
  createStaff: Staff;
  deactivateService: Scalars['Boolean']['output'];
  deactivateStaff: Scalars['Boolean']['output'];
  /** Signs in and sets the httpOnly session cookie. */
  login: User;
  /** Clears the session cookie. Always succeeds. */
  logout: Scalars['Boolean']['output'];
  /** Creates a CUSTOMER account and signs it in (sets the session cookie). */
  register: User;
  /** Replaces the whole weekly schedule of a staff member. */
  replaceWorkingHours: Staff;
  /** Opens a checkout for an unpaid booking, or returns the one still open (CUSTOMER). */
  startCheckout: Checkout;
  updateService: Service;
  updateStaff: Staff;
};


export type MutationAskAssistantArgs = {
  message: Scalars['String']['input'];
  timeZone?: InputMaybe<Scalars['String']['input']>;
};


export type MutationCancelBookingArgs = {
  id: Scalars['ID']['input'];
};


export type MutationCompleteFakePaymentArgs = {
  bookingId: Scalars['ID']['input'];
};


export type MutationCreateBookingArgs = {
  input: CreateBookingInput;
};


export type MutationCreateServiceArgs = {
  input: ServiceInput;
};


export type MutationCreateStaffArgs = {
  input: CreateStaffInput;
};


export type MutationDeactivateServiceArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeactivateStaffArgs = {
  id: Scalars['ID']['input'];
};


export type MutationLoginArgs = {
  input: LoginInput;
};


export type MutationRegisterArgs = {
  input: RegisterInput;
};


export type MutationReplaceWorkingHoursArgs = {
  days: Array<WorkingHoursInput>;
  staffId: Scalars['ID']['input'];
};


export type MutationStartCheckoutArgs = {
  bookingId: Scalars['ID']['input'];
};


export type MutationUpdateServiceArgs = {
  id: Scalars['ID']['input'];
  input: ServiceInput;
};


export type MutationUpdateStaffArgs = {
  id: Scalars['ID']['input'];
  input: UpdateStaffInput;
};

export type PageInfo = {
  __typename?: 'PageInfo';
  /** Zero-based page index. */
  page: Scalars['Int']['output'];
  size: Scalars['Int']['output'];
  totalElements: Scalars['Int']['output'];
  totalPages: Scalars['Int']['output'];
};

export type PaymentProvider =
  /** Demo provider used when booking-api runs without Stripe keys. Pay with completeFakePayment. */
  | 'FAKE'
  | 'STRIPE';

export type PaymentStatus =
  | 'EXPIRED'
  | 'FAILED'
  | 'PENDING'
  | 'REFUNDED'
  | 'SUCCEEDED';

export type Query = {
  __typename?: 'Query';
  /**
   * Free slots on one day of the business calendar. Without staffId, slots of everyone who
   * provides the service. timeZone (IANA) sets the zone of the returned times.
   */
  availability: Availability;
  /** A booking of the signed-in customer (or any booking for ADMIN/STAFF); null if not found. */
  booking?: Maybe<Booking>;
  /** The business calendar, for date pickers: availability dates are business days. */
  bookingCalendar: BookingCalendar;
  /** The signed-in user, or null for guests and expired sessions. */
  me?: Maybe<User>;
  /** The signed-in customer's bookings, newest appointment first (CUSTOMER). */
  myBookings: BookingPage;
  /**
   * The signed-in staff member's live (not cancelled) bookings on business days from..to,
   * inclusive, ordered by start (STAFF). The range covers at most 31 days.
   */
  myStaffSchedule: Array<Booking>;
  service?: Maybe<Service>;
  /** Bookable services. includeInactive requires ADMIN. */
  services: ServicePage;
  /** Staff members. includeInactive requires ADMIN. */
  staff: StaffPage;
  staffMember?: Maybe<Staff>;
};


export type QueryAvailabilityArgs = {
  date: Scalars['LocalDate']['input'];
  serviceId: Scalars['ID']['input'];
  staffId?: InputMaybe<Scalars['ID']['input']>;
  timeZone?: InputMaybe<Scalars['String']['input']>;
};


export type QueryBookingArgs = {
  id: Scalars['ID']['input'];
};


export type QueryMyBookingsArgs = {
  page?: Scalars['Int']['input'];
  size?: Scalars['Int']['input'];
};


export type QueryMyStaffScheduleArgs = {
  from: Scalars['LocalDate']['input'];
  to: Scalars['LocalDate']['input'];
};


export type QueryServiceArgs = {
  id: Scalars['ID']['input'];
};


export type QueryServicesArgs = {
  includeInactive?: Scalars['Boolean']['input'];
  page?: Scalars['Int']['input'];
  size?: Scalars['Int']['input'];
};


export type QueryStaffArgs = {
  includeInactive?: Scalars['Boolean']['input'];
  page?: Scalars['Int']['input'];
  size?: Scalars['Int']['input'];
};


export type QueryStaffMemberArgs = {
  id: Scalars['ID']['input'];
};

export type RegisterInput = {
  email: Scalars['String']['input'];
  fullName: Scalars['String']['input'];
  password: Scalars['String']['input'];
};

export type Role =
  | 'ADMIN'
  | 'CUSTOMER'
  | 'STAFF';

export type Service = {
  __typename?: 'Service';
  active: Scalars['Boolean']['output'];
  description?: Maybe<Scalars['String']['output']>;
  durationMinutes: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  price: Scalars['Decimal']['output'];
};

export type ServiceInput = {
  active?: InputMaybe<Scalars['Boolean']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  durationMinutes: Scalars['Int']['input'];
  name: Scalars['String']['input'];
  price: Scalars['Decimal']['input'];
};

export type ServicePage = {
  __typename?: 'ServicePage';
  items: Array<Service>;
  pageInfo: PageInfo;
};

export type ServiceSummary = {
  __typename?: 'ServiceSummary';
  durationMinutes: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type Slot = {
  __typename?: 'Slot';
  end: Scalars['DateTime']['output'];
  /** Who is free at this time. With no staffId, the first free staff member. */
  staff: StaffRef;
  /** Start with the UTC offset of the requested time zone. */
  start: Scalars['DateTime']['output'];
};

export type Staff = {
  __typename?: 'Staff';
  active: Scalars['Boolean']['output'];
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  services: Array<ServiceSummary>;
  workingHours: Array<WorkingHours>;
};

export type StaffPage = {
  __typename?: 'StaffPage';
  items: Array<Staff>;
  pageInfo: PageInfo;
};

export type StaffRef = {
  __typename?: 'StaffRef';
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
};

export type UpdateStaffInput = {
  active: Scalars['Boolean']['input'];
  fullName: Scalars['String']['input'];
  serviceIds: Array<Scalars['ID']['input']>;
};

export type User = {
  __typename?: 'User';
  createdAt: Scalars['DateTime']['output'];
  email: Scalars['String']['output'];
  fullName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  role: Role;
};

export type WorkingHours = {
  __typename?: 'WorkingHours';
  dayOfWeek: DayOfWeek;
  endTime: Scalars['LocalTime']['output'];
  startTime: Scalars['LocalTime']['output'];
};

export type WorkingHoursInput = {
  dayOfWeek: DayOfWeek;
  endTime: Scalars['LocalTime']['input'];
  startTime: Scalars['LocalTime']['input'];
};

export const typeDefs = /* GraphQL */ `
  """
  ISO-8601 instant in UTC, e.g. "2026-12-13T14:25:04Z".
  """
  scalar DateTime

  """
  Money amount as a string with two fraction digits, e.g. "30.00". Never a float.
  """
  scalar Decimal

  """
  Wall-clock time in 24-hour "HH:mm" format, e.g. "09:30".
  """
  scalar LocalTime

  """
  Calendar date without a time zone, "YYYY-MM-DD".
  """
  scalar LocalDate

  """
  Values of extensions.code on errors returned by this API. Not used as a field type; it
  documents the contract so clients can generate a type for it.
  """
  enum ErrorCode {
    "Invalid input. extensions.fieldErrors maps field names to messages when available."
    BAD_USER_INPUT
    "register created the account, but signing in afterwards failed. Ask the user to sign in."
    SIGN_IN_REQUIRED
    "Wrong credentials, or the session is missing or expired."
    UNAUTHENTICATED
    "The signed-in user's role may not perform this operation."
    FORBIDDEN
    NOT_FOUND
    "The operation conflicts with the current state, e.g. a slot that was just taken."
    CONFLICT
    TOO_MANY_REQUESTS
    "booking-api is unreachable or timed out. Retrying later may help."
    BACKEND_UNAVAILABLE
    INTERNAL_SERVER_ERROR
  }

  enum Role {
    ADMIN
    STAFF
    CUSTOMER
  }

  enum DayOfWeek {
    MONDAY
    TUESDAY
    WEDNESDAY
    THURSDAY
    FRIDAY
    SATURDAY
    SUNDAY
  }

  type User {
    id: ID!
    email: String!
    fullName: String!
    role: Role!
    createdAt: DateTime!
  }

  type Service {
    id: ID!
    name: String!
    description: String
    durationMinutes: Int!
    price: Decimal!
    active: Boolean!
  }

  type ServiceSummary {
    id: ID!
    name: String!
    durationMinutes: Int!
  }

  type WorkingHours {
    dayOfWeek: DayOfWeek!
    startTime: LocalTime!
    endTime: LocalTime!
  }

  type Staff {
    id: ID!
    fullName: String!
    active: Boolean!
    services: [ServiceSummary!]!
    workingHours: [WorkingHours!]!
  }

  enum BookingStatus {
    "Created and holding the slot until paymentDeadline."
    PENDING_PAYMENT
    CONFIRMED
    CANCELLED
    COMPLETED
  }

  enum PaymentProvider {
    STRIPE
    "Demo provider used when booking-api runs without Stripe keys. Pay with completeFakePayment."
    FAKE
  }

  enum PaymentStatus {
    PENDING
    SUCCEEDED
    FAILED
    EXPIRED
    REFUNDED
  }

  type StaffRef {
    id: ID!
    fullName: String!
  }

  type Slot {
    "Start with the UTC offset of the requested time zone."
    start: DateTime!
    end: DateTime!
    "Who is free at this time. With no staffId, the first free staff member."
    staff: StaffRef!
  }

  type Availability {
    "Day of the business calendar."
    date: LocalDate!
    "Time zone the slot times are expressed in."
    timeZone: String!
    "Time zone of the business calendar."
    businessTimeZone: String!
    durationMinutes: Int!
    "Free slots, ordered by start; one per start time."
    slots: [Slot!]!
  }

  "Which parser read an assistant request."
  enum AssistantInterpreter {
    "Claude, when booking-api has an Anthropic API key."
    AI
    "booking-api's rule-based parser: without an API key, or when the AI call failed."
    RULES
  }

  "How the assistant understood the request. Null fields were not given or not found."
  type AssistantInterpretation {
    service: BookingServiceRef
    staff: StaffRef
    "Requested day of the business calendar."
    date: LocalDate
    "Start no earlier than this, business time zone."
    earliest: LocalTime
    "End no later than this, business time zone."
    latest: LocalTime
  }

  "A free slot that matches the request; book it with createBooking."
  type AssistantSuggestion {
    serviceId: ID!
    staff: StaffRef!
    "Start with the UTC offset of the requested time zone."
    start: DateTime!
    end: DateTime!
  }

  type AssistantAnswer {
    interpretedBy: AssistantInterpreter!
    interpretation: AssistantInterpretation!
    "A short explanation for the customer, e.g. what is missing from the request."
    message: String!
    "Up to 10 free slots, earliest first; empty when the request is incomplete or nothing is free."
    suggestions: [AssistantSuggestion!]!
  }

  type BookingCalendar {
    "IANA time zone of the business calendar, e.g. Europe/Chisinau."
    timeZone: String!
    "Today in the business calendar: the first day that can be booked."
    today: LocalDate!
  }

  type BookingServiceRef {
    id: ID!
    name: String!
  }

  type CustomerRef {
    id: ID!
    fullName: String!
  }

  type Booking {
    id: ID!
    status: BookingStatus!
    service: BookingServiceRef!
    staff: StaffRef!
    customer: CustomerRef!
    start: DateTime!
    end: DateTime!
    "Price fixed when the booking was made."
    price: Decimal!
    "ISO 4217 code, e.g. EUR."
    currency: String!
    "Until when an unpaid booking holds its slot; null once paid or cancelled."
    paymentDeadline: DateTime
    createdAt: DateTime!
  }

  type Checkout {
    bookingId: ID!
    provider: PaymentProvider!
    status: PaymentStatus!
    amount: Decimal!
    currency: String!
    "Stripe's hosted payment page; send the browser there. Null for the FAKE provider."
    checkoutUrl: String
    expiresAt: DateTime!
  }

  input CreateBookingInput {
    serviceId: ID!
    staffId: ID!
    "Must be the start of a slot returned by availability."
    startAt: DateTime!
  }

  type PageInfo {
    "Zero-based page index."
    page: Int!
    size: Int!
    totalElements: Int!
    totalPages: Int!
  }

  type BookingPage {
    items: [Booking!]!
    pageInfo: PageInfo!
  }

  type ServicePage {
    items: [Service!]!
    pageInfo: PageInfo!
  }

  type StaffPage {
    items: [Staff!]!
    pageInfo: PageInfo!
  }

  input RegisterInput {
    email: String!
    password: String!
    fullName: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input ServiceInput {
    name: String!
    description: String
    durationMinutes: Int!
    price: Decimal!
    active: Boolean
  }

  input CreateStaffInput {
    email: String!
    password: String!
    fullName: String!
    serviceIds: [ID!]!
  }

  input UpdateStaffInput {
    fullName: String!
    active: Boolean!
    serviceIds: [ID!]!
  }

  input WorkingHoursInput {
    dayOfWeek: DayOfWeek!
    startTime: LocalTime!
    endTime: LocalTime!
  }

  type Query {
    "The signed-in user, or null for guests and expired sessions."
    me: User
    "Bookable services. includeInactive requires ADMIN."
    services(includeInactive: Boolean! = false, page: Int! = 0, size: Int! = 20): ServicePage!
    service(id: ID!): Service
    "Staff members. includeInactive requires ADMIN."
    staff(includeInactive: Boolean! = false, page: Int! = 0, size: Int! = 20): StaffPage!
    staffMember(id: ID!): Staff
    """
    Free slots on one day of the business calendar. Without staffId, slots of everyone who
    provides the service. timeZone (IANA) sets the zone of the returned times.
    """
    availability(serviceId: ID!, staffId: ID, date: LocalDate!, timeZone: String): Availability!
    "The business calendar, for date pickers: availability dates are business days."
    bookingCalendar: BookingCalendar!
    "The signed-in customer's bookings, newest appointment first (CUSTOMER)."
    myBookings(page: Int! = 0, size: Int! = 20): BookingPage!
    """
    The signed-in staff member's live (not cancelled) bookings on business days from..to,
    inclusive, ordered by start (STAFF). The range covers at most 31 days.
    """
    myStaffSchedule(from: LocalDate!, to: LocalDate!): [Booking!]!
    "A booking of the signed-in customer (or any booking for ADMIN/STAFF); null if not found."
    booking(id: ID!): Booking
  }

  type Mutation {
    "Creates a CUSTOMER account and signs it in (sets the session cookie)."
    register(input: RegisterInput!): User!
    "Signs in and sets the httpOnly session cookie."
    login(input: LoginInput!): User!
    "Clears the session cookie. Always succeeds."
    logout: Boolean!
    createService(input: ServiceInput!): Service!
    updateService(id: ID!, input: ServiceInput!): Service!
    deactivateService(id: ID!): Boolean!
    createStaff(input: CreateStaffInput!): Staff!
    updateStaff(id: ID!, input: UpdateStaffInput!): Staff!
    deactivateStaff(id: ID!): Boolean!
    "Replaces the whole weekly schedule of a staff member."
    replaceWorkingHours(staffId: ID!, days: [WorkingHoursInput!]!): Staff!
    "Books a slot (CUSTOMER). The booking starts as PENDING_PAYMENT and holds the slot."
    createBooking(input: CreateBookingInput!): Booking!
    """
    Cancels a booking that has not started yet (its CUSTOMER or an ADMIN). A paid booking is
    refunded in full; an unpaid one releases its slot. CONFLICT if it cannot be cancelled.
    """
    cancelBooking(id: ID!): Booking!
    "Opens a checkout for an unpaid booking, or returns the one still open (CUSTOMER)."
    startCheckout(bookingId: ID!): Checkout!
    "Pays an unpaid booking with the FAKE provider and returns the updated booking (CUSTOMER)."
    completeFakePayment(bookingId: ID!): Booking!
    """
    Suggests free slots for a plain-English request such as "Haircut on Friday after 6pm with
    Anna" (signed-in users). Times in the request are read in the business time zone; timeZone
    (IANA) sets the zone of the suggested times. TOO_MANY_REQUESTS when asked too often.
    """
    askAssistant(message: String!, timeZone: String): AssistantAnswer!
  }
`;
